// Talk or type, thinking, and checking what was understood.
import { SR, listening } from '../../app/voice.js';
import { WD, niceDay, niceTime } from '../../core/dates.js';
import { cap1, esc } from '../../core/text.js';
import { KINDS, ORDER } from '../../domain/kinds.js';
import { realSteps } from '../../domain/rules.js';
import { state } from '../../storage/store.js';

export const micStatusText = () => listening ? 'Listening… just talk. Tap to pause.' : 'Tap to talk';

export function vDump() {
  const mic = SR
    ? `<div class="center"><button id="micBtn" class="bigmic sm ${listening ? 'on' : ''}" data-a="talk" aria-pressed="${listening}" aria-label="Talk"></button>
       <p id="micStatus" class="m small" role="status">${micStatusText()}</p></div>`
    : `<p class="m small">Type it all out. Tip: the 🎤 on your keyboard lets you talk.</p>`;
  return `<h1>What’s on your mind?</h1>
    ${mic}
    <textarea id="dumpText" data-change="draft" placeholder="passport runs out in March, gym more, laundry piling up, dentist Tuesday at 3…">${esc(state.draft)}</textarea>
    <div class="sp"></div>
    <button class="btn p" data-a="sort">Done</button>
    <button class="btn g" data-a="cancel">Cancel</button>`;
}

export function vThinking() {
  return `<div class="sp"></div><div class="center"><div class="pulse"></div><h1>Sorting your thoughts…</h1><p class="m">This takes a few seconds.</p></div><div class="sp"></div>`;
}

export function itemHint(it) {
  switch (it.kind) {
    case 'habit': return [it.time && niceTime(it.time), it.tiny && `Tiny start: ${it.tiny}`, it.anchor, it.days?.length ? it.days.map(d => WD[d]).join(' ') : ''].filter(Boolean).join(' · ');
    case 'chore': return [`About every ${it.every === 1 ? 'day' : it.every + ' days'}`, it.enough && `${it.enough} is enough`].filter(Boolean).join(' · ');
    case 'todo': { const n = realSteps(it).length; return [it.date && `remind ${niceDay(it.date)}${it.time ? ' at ' + niceTime(it.time) : ''}`, n > 1 ? `${n} small steps` : `about ${it.steps[0]?.min || 10} min`, it.due && `by ${niceDay(it.due)}`].filter(Boolean).join(' · '); }
    case 'event': return [it.date ? cap1(niceDay(it.date)) : 'No date yet', niceTime(it.time)].filter(Boolean).join(' ');
    case 'list': { const o = it.items.filter(x => !x.done); return o.length ? `${o.length} to get · ${o.slice(0, 3).map(x => x.t).join(', ')}${o.length > 3 ? '…' : ''}` : 'All got'; }
    case 'park': return it.note || (it.worry ? 'A worry, written down so you can let it go for now' : 'Idea, saved for later');
  }
  return '';
}

export function vReview() {
  const p = state.pending || [];
  if (!p.length) return `<h1>I didn’t find anything to sort.</h1><button class="btn p" data-a="go" data-v="dump">Try again</button>`;
  const groups = ORDER.map(k => {
    const rows = p.map((it, i) => ({ it, i })).filter(x => x.it.kind === k);
    if (!rows.length) return '';
    return `<div class="grp"><h3><i class="k-${k}"></i>${KINDS[k].label}${KINDS[k].hint ? ' · ' + KINDS[k].hint : ''}</h3>
      ${rows.map(({ it, i }) => `<button class="row" data-a="fix" data-i="${i}"><b>${esc(it.title)}</b><small>${esc(itemHint(it))}</small></button>`).join('')}</div>`;
  }).join('');
  return `<h1>Does this look right?</h1>
    <p class="m small">${p.length} thing${p.length === 1 ? '' : 's'}${state.pendingNote ? ' · ' + esc(state.pendingNote) : ''}. Tap one to fix it.</p>
    ${groups}
    <div class="sp"></div>
    <button class="btn p" data-a="accept">Looks right</button>
    <button class="btn g" data-a="redo">Start over</button>`;
}
