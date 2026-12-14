// What is active today, and the one thing to show.
import { addDays, nowMin, toMin, today } from '../core/dates.js';
import { byPriority, curStep, todoDone } from '../domain/rules.js';
import { piecesOn } from './roadmap.js';
import { save, state } from '../storage/store.js';

// Prepare wait steps: a wait starts counting when the step before it is finished.
export function tickWaits() {
  let changed = false;
  for (const t of state.items) {
    if (t.kind !== 'todo') continue;
    const s = curStep(t);
    if (s && s.wait && !s.until) { s.until = addDays(today(), s.wait); changed = true; }
  }
  if (changed) save();
}

// To-dos you could work on that day, most important first (deadline, then least put-off, then oldest).
export function activeTodos(k) {
  const c = state.items.filter(t => t.kind === 'todo' && !todoDone(t) && !(t.snooze && t.snooze > k) && !(t.date && t.date > k))
    .filter(t => { const s = curStep(t); return !(s.wait && s.until > k); });
  return c.sort(byPriority);
}

export const nowPick = () => { const k = today(), m = nowMin(); if (resting(k)) return null; return activeTodos(k).find(t => t.date === k && t.time && toMin(t.time) <= m + 30 && !(t.later > Date.now())) || piecesOn(k).find(p => !(p.t.later > Date.now()))?.t || null; };

export function countToday() { if (state.today.day !== today()) state.today = { day: today(), n: 0, more: false, rest: false }; return state.today; }

export const resting = k => k === today() && countToday().rest;
