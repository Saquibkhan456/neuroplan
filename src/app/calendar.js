// Sending today to the calendar.
import { nudgesOn } from './nudges.js';
import { addDays, toHM, today } from '../core/dates.js';
import { planDay } from '../planning/day.js';
import { NATIVE } from '../platform/env.js';
import { appUrl, buildIcs, download, eventText } from '../platform/files.js';
import { save, state } from '../storage/store.js';
import { render } from '../ui/router.js';
import { closeSheet } from '../ui/sheet.js';
import { planSheet } from '../ui/sheets/reminders.js';
import { toast } from '../ui/toast.js';

export function ics(e) {
  if (NATIVE) { if (state.nudges) toast('I’ll nudge you an hour before.'); else { closeSheet(); planSheet(); } return; }
  download(buildIcs([{ uid: e.id, date: e.date, time: e.time, min: e.dur || 60, title: e.title, alarm: 60 }]),
    `${e.title.replace(/[^\w]+/g, '-').slice(0, 40) || 'event'}.ics`);
}

// The morning nudge that makes the whole thing a habit: every day at day start, "Set today's reminders".
export const loopEvent = () => ({ uid: 'plan-my-day', date: addDays(today(), 1), time: state.day.start, min: 5, rrule: 'FREQ=DAILY',
  title: 'Morning. Set today’s reminders', desc: `Open NeuroPlan and tap “Remind me today”. It takes 10 seconds.\n${appUrl()}#today`, alarm: 0 });

export async function exportDay() {
  if (NATIVE) {
    await nudgesOn(); return;
  }
  const k = today(), { plan } = planDay(k);
  const evs = plan.map(p => ({ uid: `${p.id}-${k}-${toHM(p.at).replace(':', '')}`, date: k, time: toHM(p.at), min: p.min, ...eventText(p), alarm: 0 }));
  const withLoop = !state.loopAdded;
  if (withLoop) evs.push(loopEvent());
  if (!evs.length) { toast('Nothing to remind you about today.'); return; }
  download(buildIcs(evs), `neuroplan-${k}.ics`);
  state.calDay = k; if (withLoop) state.loopAdded = true; save(); closeSheet(); render();
  toast('Open the downloaded file and add it to your calendar.');
}
