// Turning reminders on and checking they work.
import { today } from '../core/dates.js';
import { BRAND_OK, brandOf, health, setHealth } from './nudge-health.js';
import { save, state } from '../storage/store.js';
import { $ } from '../ui/dom.js';
import { render, view } from '../ui/router.js';
import { closeSheet } from '../ui/sheet.js';
import { nudgeSheet } from '../ui/sheets/nudges.js';
import { toast } from '../ui/toast.js';

export async function checkHealth() {
  const h = await window.NPNative?.health?.().catch(() => null); if (!h) return;
  const was = JSON.stringify(health); setHealth(h); if (JSON.stringify(h) === was) return;
  if (!$('#sheet').hidden && $('#sheet .nudgeset')) nudgeSheet(); else if (view === 'today') render(); // only the page behind; an open sheet stays
}

// Turning nudges on: ask for notifications, then show the setup only if something still blocks them.
export async function nudgesOn() {
  if (!(await window.NPNative.turnOn())) { toast('Notifications are off for NeuroPlan. You can allow them in your phone’s settings.'); return false; }
  state.nudges = true; state.calDay = today(); save(); closeSheet(); render();
  await checkHealth();
  if (health && (!health.battery || !health.exact || (brandOf() && localStorage.getItem(BRAND_OK) !== '1'))) nudgeSheet('Nudges are on. A quick check so your phone doesn’t hold them back.');
  else toast('Nudges are on. One calm buzz each morning, plus times you set.');
  return true;
}
