// "I have some time": picks small things that fit, and remembers where you are.
import { daysBetween, toMin, today } from '../core/dates.js';
import { PLACE_OK } from '../domain/kinds.js';
import { choreDue, curStep, habitDue, realSteps } from '../domain/rules.js';
import { WINDOW } from '../planning/day.js';
import { activeTodos, countToday } from '../planning/today.js';
import { state } from '../storage/store.js';

// ---------- "I have some time": one small thing that fits ----------
let quick = null, quickPlace = '', quickPlaceAt = 0, quickEnergy = 'ok'; // quick = { min, place, until, seen, swaps, cur }

export const PLACE_LABEL = { work: 'At work', home: 'At home', out: 'Out' };

export function quickCandidates(minutes, place, energy) {
  const low = energy === 'low';
  const k = today(), ok = PLACE_OK[place] || PLACE_OK.home, out = [];
  const nowD = new Date(), m = nowD.getHours() * 60 + nowD.getMinutes();
  const openNow = w => { const win = WINDOW[w]; return !win || (m >= win[0] && m + 5 <= win[1]); }; // no calls before offices open
  const todos = activeTodos(k).map(t => ({ t, s: curStep(t) })).filter(x => !x.s.wait && ok.includes(x.s.where || 'any') && openNow(x.s.where))
    .filter(x => !low || !/\b(call|ring|phone|meeting|talk to)\b/i.test(x.s.t)); // low energy: no calls
  const fits = x => x.s.min <= (low ? Math.min(minutes, 5) : minutes), soon = x => x.t.due && daysBetween(k, x.t.due) <= 14;
  const asTodo = (x, partial) => ({ type: 'todo', id: x.t.id, title: x.s.t, min: partial ? minutes : x.s.min, partial,
    sub: [realSteps(x.t).length > 1 ? x.t.title : '', x.t.why].filter(Boolean).join(' · ') });
  // 1. a next step with a deadline coming, 2. one you've put off, 3. a chore's "enough" version (at home),
  // 4. any other step that fits, 5. a habit's tiny version, 6. just starting the top one.
  todos.filter(x => fits(x) && soon(x)).forEach(x => out.push(asTodo(x)));
  todos.filter(x => fits(x) && x.t.skips > 0).forEach(x => out.push(asTodo(x)));
  if (place === 'out') state.items.filter(l => l.kind === 'list' && l.items.some(x => !x.done)).forEach(l => {
    const o = l.items.filter(x => !x.done);
    out.push({ type: 'list', id: l.id, title: `${l.title}: ${o.length} thing${o.length === 1 ? '' : 's'}`, sub: o.slice(0, 3).map(x => x.t).join(', ') + (o.length > 3 ? '…' : ''), min: Math.min(minutes, 20) });
  });
  if (place === 'home' && (minutes >= 10 || low)) state.items.filter(c => c.kind === 'chore' && choreDue(c) && c.last !== k)
    .forEach(c => out.push({ type: 'chore', id: c.id, title: low ? `${c.title}: just 5 minutes` : c.enough ? `${c.title}: just ${c.enough}` : c.title, sub: 'Any amount counts', min: low ? Math.min(minutes, 5) : Math.min(minutes, 15) }));
  todos.filter(fits).forEach(x => out.push(asTodo(x)));
  state.items.filter(h => h.kind === 'habit' && habitDue(h, k) && !h.log?.[k] && ok.includes(h.where || 'any'))
    .forEach(h => out.push({ type: 'habit', id: h.id, title: h.tiny ? `${h.title}: ${h.tiny}` : h.title, sub: 'The tiny version counts', min: Math.min(minutes, low ? 5 : 10) }));
  todos.filter(x => !fits(x)).slice(0, 1).forEach(x => out.push(low ? { ...asTodo(x, true), min: Math.min(minutes, 2), look: true } : asTodo(x, true)));
  const seen = new Set();
  return out.filter(p => !seen.has(p.type + p.id) && seen.add(p.type + p.id));
}

export function quickDefaults() { // place and energy are remembered for 2 hours
  const D = state.day, now = new Date(), m = now.getHours() * 60 + now.getMinutes();
  const atWork = D.workDays.includes(now.getDay()) && m >= toMin(D.workStart) && m < toMin(D.workEnd);
  if (!quickPlace || Date.now() - quickPlaceAt > 2 * 3600e3) { quickPlace = atWork ? 'work' : 'home'; quickEnergy = 'ok'; }
  if (countToday().low) quickEnergy = 'low';
}

export { quick, quickPlace, quickPlaceAt, quickEnergy };
export const setQuick = v => { quick = v; };
export const setQuickPlace = v => { quickPlace = v; };
export const setQuickPlaceAt = v => { quickPlaceAt = v; };
export const setQuickEnergy = v => { quickEnergy = v; };
