// Coming back after time away.
import { daysBetween, today } from '../core/dates.js';
import { curStep, todoDone } from '../domain/rules.js';
import { activeTodos } from '../planning/today.js';
import { save, state } from '../storage/store.js';

// Coming back after a while: nothing is "late". Reminders whose time has passed quietly become normal to-dos,
// and after 2+ days away Today shows a calm welcome with one easy way back in.
export function checkAway() {
  const k = today();
  for (const t of state.items) if (t.kind === 'todo' && t.date && t.date < k && t.time && !todoDone(t)) { t.date = ''; t.time = ''; }
  if (state.seen && daysBetween(state.seen, k) >= 2) state.back = k;
  if (state.seen !== k) { state.seen = k; save(); }
}

export function easyStep() {
  return activeTodos(today()).map(t => ({ t, s: curStep(t) })).filter(x => x.s && !x.s.wait).sort((a, b) => a.s.min - b.s.min)[0] || null;
}
