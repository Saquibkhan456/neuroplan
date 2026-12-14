// Lists and routines.
import { addDays, today } from '../../core/dates.js';
import { esc } from '../../core/text.js';
import { choreDue, choreFresh, habitDue, habitMissedYesterday } from '../../domain/rules.js';
import { state } from '../../storage/store.js';
import { param } from '../router.js';

export function vList() {
  const l = state.items.find(i => i.id === param && i.kind === 'list');
  if (!l) return `<h1>Not found</h1><button class="btn" data-a="go" data-v="plans">Back to plans</button>`;
  const open = l.items.map((x, i) => ({ x, i })).filter(o => !o.x.done), got = l.items.map((x, i) => ({ x, i })).filter(o => o.x.done);
  const row = ({ x, i }) => `<button class="tick ${x.done ? 'done' : ''}" data-a="litem" data-id="${l.id}" data-i="${i}" aria-pressed="${x.done}"><span class="ring ${x.done ? 'd' : ''}"></span><div><b>${esc(x.t)}</b></div></button>`;
  return `<button class="link" data-a="go" data-v="plans" aria-label="Back to plans">‹ Plans</button>
    <h1>${esc(l.title)}</h1>
    <div class="addrow"><input id="lAdd" data-id="${l.id}" placeholder="Add something…" maxlength="160" autocomplete="off"><button class="btn p" data-a="ladd" data-id="${l.id}">Add</button></div>
    ${open.length ? `<div>${open.map(row).join('')}</div>` : `<p class="m">${l.items.length ? 'Got everything.' : 'Nothing on it yet. Say “add milk to groceries”.'}</p>`}
    ${got.length ? `<details class="park"><summary>Got (${got.length}) ✓</summary>${got.map(row).join('')}<button class="btn g" data-a="lclear" data-id="${l.id}">Clear these</button></details>` : ''}
    <div class="sp"></div>
    <button class="btn g danger" data-a="del" data-id="${l.id}">Remove this list</button>`;
}

export function vRoutines() {
  const hb = state.items.filter(i => i.kind === 'habit'), ch = state.items.filter(i => i.kind === 'chore');
  const k = today();
  const dots = h => Array.from({ length: 14 }, (_, n) => { const d = addDays(k, n - 13); return `<i class="${h.log?.[d] ? 'd' : ''} ${habitDue(h, d) ? '' : 'x'}"></i>`; }).join('');
  const hits = h => { let due = 0, done = 0; for (let n = 0; n < 14; n++) { const d = addDays(k, -n); if (d < h.created) break; if (habitDue(h, d)) { due++; if (h.log?.[d]) done++; } } return { due, done }; };
  return `<h1>Routines</h1><p class="m">No streaks to lose. Just come back.</p>
    ${hb.length ? `<div class="grp"><h3><i class="k-habit"></i>Habits</h3>${hb.map(h => { const x = hits(h); return `<button class="row" data-a="item" data-id="${h.id}"><b>${esc(h.title)}</b>
      <small>${habitMissedYesterday(h) ? `Easy version today: ${esc(h.tiny || 'just 2 minutes')}` : x.done ? `${x.done} time${x.done === 1 ? '' : 's'} in the last 2 weeks` : esc([h.anchor, h.tiny].filter(Boolean).join(' · '))}</small>
      <div class="dots" aria-hidden="true">${dots(h)}</div></button>`; }).join('')}</div>` : ''}
    ${ch.length ? `<div class="grp"><h3><i class="k-chore"></i>Chores</h3>${ch.map(c => { const f = choreFresh(c); return `<button class="row" data-a="item" data-id="${c.id}"><b>${esc(c.title)}</b>
      <small>${c.last === k ? 'Done today' : choreDue(c) ? 'Due now' : f < .35 ? 'Due soon' : 'Fine for now'}</small>
      <div aria-hidden="true" class="bar chore"><span data-w="${f * 100}"></span></div></button>`; }).join('')}</div>` : ''}
    ${!hb.length && !ch.length ? `<p class="m">Nothing yet. Tell me about things you want to do regularly, like “read Quran after Fajr” or “laundry once a week”.</p>` : ''}`;
}
