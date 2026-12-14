// The next seven days.
import { addDays, niceDay, today } from '../../core/dates.js';
import { cap1, esc } from '../../core/text.js';
import { todoDone } from '../../domain/rules.js';
import { estTxt } from '../../learning/estimates.js';
import { piecesOn, roadmap } from '../../planning/roadmap.js';
import { state } from '../../storage/store.js';

// The goals' roadmap for the next 7 days: which small piece lands on which day.
export function vWeek() {
  const k0 = today(), r = roadmap(), days = Array.from({ length: 7 }, (_, n) => addDays(k0, n));
  const todos = state.items.filter(t => t.kind === 'todo');
  const html = days.map(k => {
    const done = k === k0 ? todos.flatMap(t => t.steps.filter(x => x.doneOn === k0).map(x => ({ t, s: x, done: true }))) : [];
    const ps = [...done, ...piecesOn(k)];
    const ends = todos.filter(t => !todoDone(t) && (t.due || r.finish[t.id]) === k);
    return `<div class="rday${k === k0 ? ' today' : ''}"><h3>${esc(cap1(niceDay(k)))}</h3>
      ${ps.length ? ps.map(p => `<button class="rpiece${p.done ? ' done' : ''}" data-a="go" data-v="p/${p.t.id}"><b>${esc(p.s.wait ? `Check: ${p.s.t}` : p.s.t)}${p.done ? ' ✓' : ''}</b><small>${esc(p.t.title)}${p.s.wait || p.done ? '' : ` · ${estTxt(p.s)}`}</small></button>`).join('') : '<p class="m small">Free</p>'}
      ${ends.map(t => `<p class="m small">Finish line: ${esc(t.title)}</p>`).join('')}</div>`;
  }).join('');
  const later = todos.reduce((n, t) => n + t.steps.filter((x, i) => !x.done && (r.day.get(`${t.id}:${i}`) || '') > days[6]).length, 0);
  return `<button class="link" data-a="go" data-v="plans" aria-label="Back to plans">‹ Plans</button>
    <h1>Your week</h1><p class="m">Small pieces, spread out. If a day doesn’t happen, the rest moves along by itself.</p>
    <div class="roadmap">${html}</div>${later ? `<p class="m small">After that: ${later} more piece${later === 1 ? '' : 's'}.</p>` : ''}`;
}
