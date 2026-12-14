// When will a saved thing come up again?
import { addDays, niceDay, niceTime, toHM, today } from '../core/dates.js';
import { curStep } from '../domain/rules.js';
import { planDay } from './day.js';
import { stepDay } from './roadmap.js';

// One short thing: no review screen, just a line saying where it went (with Undo).
// "Handled": say exactly when something comes back, so the brain can let go of it.
export function whenBack(it) {
  const k0 = today(), when = (k, m) => `${niceDay(k)} at ${niceTime(toHM(m))}`;
  if (it.kind === 'todo' && it.time) return { at: `${niceDay(it.date)} at ${niceTime(it.time)}` };
  if (it.kind === 'todo' && curStep(it)) { // same day the roadmap uses, so "today" always means today
    const d = stepDay(it, curStep(it)); if (d) return { at: d === k0 ? 'on Today now' : `on Today ${niceDay(d)}`, step: curStep(it).t, fixed: false };
  }
  if (it.kind === 'todo' || it.kind === 'habit' || it.kind === 'chore') {
    const skip = new Set(); // assume what's planned for earlier days gets done
    for (let n = 0; n < 14; n++) {
      const k = addDays(k0, n), plan = planDay(k, skip).plan, p = plan.find(x => x.id === it.id);
      if (p) return { at: p.fixed ? when(k, p.at) : k === k0 ? 'on Today now' : `on Today ${niceDay(k)}`, step: p.title, fixed: !!p.fixed }; // planned slots don't buzz: promise the day, not a time
      plan.forEach(x => { if (x.kind === 'todo') skip.add(x.id); });
    }
  }
  return null;
}
