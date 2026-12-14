// Everything at a glance.
import { WD, addDays, niceDay, parseDay, today } from '../../core/dates.js';
import { cap1, esc } from '../../core/text.js';
import { byPriority, curStep, realSteps, todoDone } from '../../domain/rules.js';
import { estTxt, estimate } from '../../learning/estimates.js';
import { track } from '../../planning/explain.js';
import { doneToday, piecesOn, roadmap } from '../../planning/roadmap.js';
import { state } from '../../storage/store.js';
import { itemHint } from './capture.js';

// ---------- overview: everything at a glance, so nothing has to be kept in your head ----------
// Line icons (paths only, drawn by styles.css).
export const ICONS = {
  id: 'M5 4h14v16H5z M12 8a3 3 0 1 0 0 6a3 3 0 1 0 0-6z M9 17h6',
  money: 'M6 3h12v18l-3-2-3 2-3-2-3 2z M9 8h6 M9 12h6',
  health: 'M12 20s-8-4.5-8-11a4.3 4.3 0 0 1 8-2.3A4.3 4.3 0 0 1 20 9c0 6.5-8 11-8 11z',
  car: 'M4 16v-4l2-5h12l2 5v4z M4 12h16 M7 16v3 M17 16v3',
  travel: 'M21 3L3 10.5l7 2.5 2.5 7z M10 13l11-10',
  study: 'M12 6C10 4 6 4 3 5v14c3-1 7-1 9 1c2-2 6-2 9-1V5c-3-1-7-1-9 1z M12 6v14',
  work: 'M3 8h18v12H3z M9 8V4h6v4 M3 13h18',
  gift: 'M4 10h16v11H4z M3 7h18v3H3z M12 7v14 M12 7C9 7 7 3 10 3c2 0 2 4 2 4s0-4 2-4c3 0 1 4-2 4',
  cart: 'M3 4h2l2.5 11h11L21 7H6 M9 20h.01 M18 20h.01',
  home: 'M3 11l9-8 9 8 M5 10v11h14V10 M10 21v-6h4v6',
  phone: 'M5 3h4l2 5-2.5 1.5a12 12 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z',
  pin: 'M12 21s7-6 7-11.5a7 7 0 0 0-14 0C5 15 12 21 12 21z M12 7.5a2 2 0 1 0 0 4a2 2 0 1 0 0-4z',
};

export const TOPICS = [[/\b(passport|visa|id card|licen[cs]e)\b/i, 'id'], [/\b(tax|bank|bill|money|pay|rent|fine|insurance|invoice|budget)\b/i, 'money'],
  [/\b(doctor|dentist|health|medic\w*|gym|therapy|prescription|pharmacy)\b/i, 'health'], [/\b(car|bike|mot|garage)\b/i, 'car'], [/\b(trip|flight|travel|holiday|hotel)\b/i, 'travel'],
  [/\b(study|exam|course|read|book|class|assignment)\b/i, 'study'], [/\b(work|job|cv|resume|interview|report|project)\b/i, 'work'], [/\b(birthday|gift|party|wedding)\b/i, 'gift'],
  [/\b(buy|shop|order|groceries)\b/i, 'cart'], [/\b(clean|flat|house|home|room|laundry|kitchen|tidy|fix)\b/i, 'home'], [/\b(call|phone|email|message|reply|text)\b/i, 'phone']];

export const topicIcon = x => (TOPICS.find(([re]) => re.test(x)) || [0, 'pin'])[1];

export const ovIcon = x => `<span class="ov-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="${ICONS[topicIcon(x)]}"/></svg></span>`;

export let ovOpen = ''; // which bottom tile is unfolded: waiting | parked

export function vPlans() {
  const k0 = today(), r = roadmap(), todos = state.items.filter(i => i.kind === 'todo');
  const open = todos.filter(t => !todoDone(t)).sort(byPriority), fin = todos.filter(todoDone);
  const ev = state.items.filter(i => i.kind === 'event' && (!i.date || i.date >= k0)).sort((a, b) => ((a.date || '9') + (a.time || '')) < ((b.date || '9') + (b.time || '')) ? -1 : 1);
  const park = state.items.filter(i => i.kind === 'park'), lists = state.items.filter(i => i.kind === 'list');
  const waiting = open.filter(t => curStep(t).wait), routines = state.items.filter(i => i.kind === 'habit' || i.kind === 'chore');
  const goals = open.filter(t => realSteps(t).length > 1), quicks = open.filter(t => realSteps(t).length <= 1);
  const dated = open.filter(t => r.finish[t.id] || t.date).length;
  const top = !open.length ? 'Nothing open. Lovely.' : `${open.length} open. ${dated < open.length ? `${dated} ${dated === 1 ? 'has' : 'have'} a day.` : open.length === 1 ? 'It has a day.' : 'All have a day.'}`;
  const week = Array.from({ length: 7 }, (_, n) => {
    const day = addDays(k0, n), dn = n ? 0 : doneToday(), num = dn + piecesOn(day).length, due = open.filter(t => t.due === day);
    return `<span class="ov-day${n ? '' : ' today'}${due.length ? ' due' : ''}" aria-label="${esc(`${cap1(niceDay(day))}: ${num} piece${num === 1 ? '' : 's'}${due.length ? `, due: ${due.map(t => t.title).join(', ')}` : ''}`)}">
      <small aria-hidden="true">${WD[parseDay(day).getDay()].slice(0, 2)}</small><span class="ov-dots" aria-hidden="true">${'<i class="d"></i>'.repeat(Math.min(dn, 4))}${'<i></i>'.repeat(Math.max(0, Math.min(num, 4) - Math.min(dn, 4)))}</span>${due.length ? '<span class="ov-flag" aria-hidden="true">⚑</span>' : ''}</span>`;
  }).join('');
  const nextTxt = t => { const s = curStep(t); return s.wait ? `Waiting: ${s.t}` : `Next: ${s.t}`; };
  const when = t => t.due ? (t.due < k0 ? 'Still needed?' : `by ${niceDay(t.due)}`) : (() => { const d = t.date > k0 ? t.date : r.finish[t.id]; return d ? niceDay(d) : ''; })();
  const gcard = t => {
    const cur = curStep(t), w = /^Tight/.test(track(t)?.txt || '') ? track(t).txt : '';
    return `<button class="ov-goal" data-a="go" data-v="p/${t.id}">${ovIcon(`${t.title} ${t.why || ''}`)}<b class="ov-name">${esc(t.title)}</b><small class="ov-due">${esc(when(t))}</small>
      <span class="ov-path" aria-hidden="true">${t.steps.map(s => `<i class="${s.done ? 'd' : s === cur ? 'here' : ''}"></i>`).join('')}<i class="end"></i></span>
      <small class="ov-next">${esc(nextTxt(t))}</small>${cur.wait ? '' : `<small class="ov-est">${estTxt(cur)}, ${estimate(cur).how}</small>`}${w ? `<small class="ov-warn">${esc(w)}</small>` : ''}</button>`;
  };
  const row = (attrs, icon, title, sub) => `<button class="ov-q" ${attrs}>${ovIcon(icon)}<b>${esc(title)}</b><small>${esc(sub)}</small></button>`;
  const qrow = t => { const s = curStep(t); return row(`data-a="go" data-v="p/${t.id}"`, `${t.title} ${t.why || ''}`, t.title, s.wait ? `waiting · ${s.t}` : when(t)); };
  const irow = e => row(`data-a="item" data-id="${e.id}"`, e.title, e.title, itemHint(e));
  const group = (h, rows) => rows.length ? `<h3 class="ov-h">${h}</h3><div class="ov-quick">${rows.join('')}</div>` : '';
  const tile = (n, label, attrs, on) => n ? `<button class="ov-tile${on ? ' on' : ''}" ${attrs}><b>${n}</b><span>${label}</span></button>` : '';
  const tiles = tile(waiting.length, 'Waiting', `data-a="ovtile" data-k="waiting" aria-expanded="${ovOpen === 'waiting'}"`, ovOpen === 'waiting')
    + tile(routines.length, 'Routines', 'data-a="go" data-v="routines"')
    + tile(park.length, 'Parked', `data-a="ovtile" data-k="parked" aria-expanded="${ovOpen === 'parked'}"`, ovOpen === 'parked');
  return `<div class="ov"><h1>Everything, at a glance</h1><p class="ov-top">${top}</p>
    ${open.length ? `<button class="ov-week" data-a="go" data-v="week" aria-label="See your week">${week}</button>` : ''}
    ${goals.map(gcard).join('')}
    ${group('Quick ones', quicks.map(qrow))}
    ${group('Lists', lists.map(l => row(`data-a="go" data-v="l/${l.id}"`, `buy ${l.title}`, l.title, itemHint(l))))}
    ${group('Coming up', ev.map(irow))}
    ${tiles ? `<div class="ov-tiles">${tiles}</div>` : ''}
    ${ovOpen === 'waiting' ? group('Waiting', waiting.map(qrow)) : ovOpen === 'parked' ? group('Parked, not for now', park.map(irow)) : ''}
    ${fin.length ? `<details class="park"><summary>Finished (${fin.length})</summary><div class="ov-quick">${fin.map(t => row(`data-a="go" data-v="p/${t.id}"`, t.title, t.title, 'finished')).join('')}</div></details>` : ''}</div>`;
}
export const setOvOpen = v => { ovOpen = v; };
