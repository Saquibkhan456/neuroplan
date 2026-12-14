// Gives one day's things a time.
import { nowMin, parseDay, toMin, today } from '../core/dates.js';
import { choreDue, curStep, habitDue, realSteps } from '../domain/rules.js';
import { piecesOn } from './roadmap.js';
import { activeTodos, resting } from './today.js';
import { state } from '../storage/store.js';

// Night owls: a day that ends at 1:30 am ends at minute 1530, after midnight. Times before the day starts count as the night before.
export const dayEndMin = () => { const e = toMin(state.day.end); return e <= toMin(state.day.start) ? e + 1440 : e; };

export const dayNowMin = () => { const m = nowMin(); return m < toMin(state.day.start) && dayEndMin() > 1440 ? m + 1440 : m; };

const BUFFER = 10, MAX_STEPS = 3, MAX_CHORES = 2, MAX_TODO_MIN = 180, EVENING = 20 * 60;

export const WINDOW = { phone: [9 * 60, 17 * 60], out: [8 * 60 + 30, 20 * 60] };

export function planDay(k, skip) { // skip: to-do ids assumed done by then (for "when will this come back?")
  const D = state.day, isToday = k === today(), now = new Date();
  const from = isToday ? Math.ceil((now.getHours() * 60 + now.getMinutes() + 5) / 5) * 5 : toMin(D.start) + 15; // other days: after the morning nudge
  const dayEnd = Math.min(1440, dayEndMin()), busy = [], plan = [];
  if (resting(k)) return { plan, left: [] }; // "Fresh start": nothing more today
  const workDay = D.workDays.includes(parseDay(k).getDay());
  if (workDay) busy.push([toMin(D.workStart), toMin(D.workEnd)]);
  for (const e of state.items) if (e.kind === 'event' && e.date === k && e.time) busy.push([toMin(e.time), toMin(e.time) + (e.dur || 60)]);
  const habits = state.items.filter(h => h.kind === 'habit' && habitDue(h, k) && !h.log?.[k]);
  for (const h of habits) if (h.time) {
    busy.push([toMin(h.time), toMin(h.time) + 15]);
    if (toMin(h.time) >= from) plan.push({ at: toMin(h.time), min: 15, title: h.title, note: h.tiny ? `Tiny version: ${h.tiny}` : '', id: h.id, kind: 'habit', fixed: true });
  }
  // To-dos with a reminder time ("remind me at 6") keep that exact time.
  const nowM = isToday ? now.getHours() * 60 + now.getMinutes() : -1;
  for (const t of activeTodos(k).filter(t => t.date === k && t.time)) {
    const s = curStep(t), a = toMin(t.time), mn = s.wait ? 5 : s.min;
    busy.push([a, a + mn]);
    if (a > nowM) plan.push({ at: a, min: mn, title: s.wait ? `Check: ${s.t}` : s.t, note: realSteps(t).length > 1 ? t.title : '', id: t.id, kind: 'todo', why: t.why, where: s.where || 'any', fixed: true });
  }
  // Free gaps.
  busy.sort((a, b) => a[0] - b[0]);
  const gaps = []; let cur = Math.max(toMin(D.start), from);
  for (const [s, e] of busy) { if (s > cur) gaps.push({ a: cur, b: Math.min(s, dayEnd) }); cur = Math.max(cur, e + BUFFER); }
  if (cur < dayEnd) gaps.push({ a: cur, b: dayEnd });
  if (workDay && D.lunchStart && toMin(D.lunchStart) >= from && D.lunchStart >= D.workStart && D.lunchEnd <= D.workEnd)
    gaps.push({ a: toMin(D.lunchStart), b: toMin(D.lunchEnd), lunch: true });
  // What needs a time, most important first.
  const queue = []; let todoMin = 0;
  for (const { t, s } of piecesOn(k)) { // the roadmap already decided which pieces belong to this day
    const q = s.wait ? { min: 5, title: `Check: ${s.t}`, note: `Has it finished? (${t.title})`, where: 'any' }
      : { min: s.min, title: s.t, note: realSteps(t).length > 1 ? t.title : '', where: s.where || 'any' };
    if (todoMin + q.min > MAX_TODO_MIN) continue;
    todoMin += q.min; queue.push({ ...q, id: t.id, kind: 'todo', why: t.why });
  }
  for (const h of habits) if (!h.time) queue.push({ min: 10, title: h.title, note: h.tiny ? `Tiny version: ${h.tiny}` : '', id: h.id, kind: 'habit', where: h.where || 'any' });
  for (const c of state.items.filter(c => c.kind === 'chore' && choreDue(c) && c.last !== k).slice(0, MAX_CHORES))
    queue.push({ min: 15, title: c.title, note: c.enough ? `${c.enough} is enough` : 'Any amount counts', id: c.id, kind: 'chore', where: 'home' });
  const left = []; let calls = 0;
  for (const q of queue) {
    const [lo, hi] = WINDOW[q.where] || [0, 24 * 60];
    if (q.where === 'phone' && calls >= 1) { left.push(q); continue; }
    gaps.sort((x, y) => x.a - y.a);
    let spot = null;
    for (const g of gaps) {
      if (g.lunch && (g.used || q.kind !== 'todo' || !['phone', 'computer', 'any'].includes(q.where) || q.min > 20)) continue;
      const start = Math.max(g.a, lo);
      if (start + q.min > Math.min(g.b, hi)) continue;
      if (q.min > 15 && start >= EVENING) continue;
      spot = { g, start }; break;
    }
    if (!spot) { left.push(q); continue; }
    const { g, start } = spot;
    if (start > g.a + 5 && !g.lunch) gaps.push({ a: g.a, b: start }); // keep the earlier part of the gap usable
    g.a = start + q.min + BUFFER; if (g.lunch) g.used = true;
    if (q.where === 'phone') calls++;
    plan.push({ ...q, at: start, lunch: !!g.lunch });
  }
  plan.sort((a, b) => a.at - b.at);
  return { plan, left };
}

export { BUFFER, MAX_STEPS, MAX_CHORES, MAX_TODO_MIN, EVENING };
