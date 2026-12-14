// Says why: deadline tracking and the reason on the Today card.
import { addDays, niceDay, niceTime, today } from '../core/dates.js';
import { cap1 } from '../core/text.js';
import { isHard } from '../domain/rules.js';
import { roadmap } from './roadmap.js';

// "On track for Fri", or honest and early: "Tight: 2 pieces a day until Wed". Never quietly move a date.
export function track(t) {
  const r = roadmap(), f = r.finish[t.id], k0 = today(); if (!f) return null;
  if (!t.due) return f === k0 ? null : { txt: `Done by ${niceDay(f)}` }; // "done by today" reads like pressure: say nothing
  const left = t.steps.filter(s => !s.done).length, calm = [addDays(k0, left), addDays(t.due, 1)].sort().pop(); // one piece a day, still finishing a day early
  if (t.due < k0) return isHard(t) ? { txt: `Its date (${niceDay(t.due)}) has passed. If it still matters, a quick call or email often sorts it.` }
    : { txt: `Its date (${niceDay(t.due)}) has passed. Still needed?`, fix: [f, addDays(k0, 1)].sort().pop(), fixTxt: 'Pick a new date' };
  const per = {}; t.steps.forEach((s, i) => { const d = !s.done && r.day.get(`${t.id}:${i}`); if (d) per[d] = (per[d] || 0) + 1; });
  const most = Math.max(0, ...Object.values(per));
  if (f <= t.due && most < 2) return { txt: `On track for ${niceDay(t.due)}` };
  const txt = f <= t.due ? `Tight: ${most} pieces a day until ${niceDay(t.due)}` : `Tight for ${niceDay(t.due)}: ${left} piece${left === 1 ? '' : 's'} left. A little extra today helps.`;
  return isHard(t) ? { txt } : { txt, fix: calm, fixTxt: `Give it until ${niceDay(calm)}` };
}

// Why this is on Today, only from what we really know. Their own reason last.
export function whyToday(t) {
  const k = today(), bits = [];
  if (t.date === k) bits.push(t.time ? `You asked for this at ${niceTime(t.time)}` : 'You picked today');
  if (t.due === k) bits.push('It’s due today'); else if (t.due > k) bits.push(`Due ${niceDay(t.due)}`);
  if (t.why) bits.push(cap1(t.why));
  return bits.join(' · ');
}
