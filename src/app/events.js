// Page events: taps, typing, keys, coming back.
import { checkAway } from '../action/recovery.js';
import { checkHealth } from './nudges.js';
import { autoTimer, listening, setAutoSave, stopListening } from './voice.js';
import { today } from '../core/dates.js';
import { NATIVE } from '../platform/env.js';
import { save, state } from '../storage/store.js';
import { A } from '../ui/actions/index.js';
import { C } from '../ui/actions/inputs.js';
import { $ } from '../ui/dom.js';
import { render, renderedDay, route, view } from '../ui/router.js';
import { closeSheet } from '../ui/sheet.js';
import { closeFocus } from '../ui/sheets/focus.js';
import { scriptFill } from '../ui/sheets/script.js';

document.addEventListener('click', e => {
  const el = e.target.closest('[data-a]'); if (el && A[el.dataset.a]) { e.preventDefault(); A[el.dataset.a](el); return; }
  if (e.target.id === 'sheet') closeSheet();
});

document.addEventListener('change', e => { const el = e.target.closest('[data-change]'); if (el && C[el.dataset.change]) C[el.dataset.change](el); });

document.addEventListener('input', e => {
  if (e.target.closest?.('.script')) { scriptFill(); return; }
  if (e.target.id !== 'dumpText') return;
  setAutoSave(false); clearTimeout(autoTimer);
  if (listening) stopListening(); // typing takes over from talking
  state.draft = e.target.value; state.draftAt = Date.now(); save();
});

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { closeSheet(); closeFocus(); }
  if (e.key === 'Enter' && e.target.id === 'lAdd') { e.preventDefault(); A.ladd(e.target); }
});

window.addEventListener('hashchange', route);

document.addEventListener('visibilitychange', () => {
  if (document.hidden) { stopListening(); return; }
  if (NATIVE) checkHealth(); // back from the phone's settings: tick off what was fixed
  checkAway();
  if (view !== 'dump') render(); // new day when you come back
});

// A new day starts at midnight even if the app stays open.
setInterval(() => { if (today() !== renderedDay && view !== 'dump' && $('#sheet').hidden && $('#focus').hidden) render(); }, 60e3);
