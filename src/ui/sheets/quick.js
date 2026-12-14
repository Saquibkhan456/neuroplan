// "I have some time" sheets.
import { getContext } from '../../context/context.js';
import { state } from '../../storage/store.js';
import { PLACE_LABEL, quick, quickCandidates, quickDefaults, quickEnergy, quickPlace, setQuick } from '../../action/time-suggestions.js';
import { esc } from '../../core/text.js';
import { sheet } from '../sheet.js';

export function quickSheet() {
  quickDefaults();
  const c = getContext(state);
  sheet(`<h2>How much time do you have?</h2>
    ${c.next && c.room < 30 ? `<p class="m small">${esc(c.next.title)} in ${c.minutesToNext} min.</p>` : ''}
    <div class="chips">${Object.keys(PLACE_LABEL).map(p => `<button class="chip ${quickPlace === p ? 'on' : ''}" data-a="qplace" data-p="${p}" aria-pressed="${quickPlace === p}">${PLACE_LABEL[p]}</button>`).join('')}</div>
    <div class="chips">${[['ok', 'Energy okay'], ['low', 'Low energy']].map(([e, l]) => `<button class="chip ${quickEnergy === e ? 'on' : ''}" data-a="qenergy" data-e="${e}" aria-pressed="${quickEnergy === e}">${l}</button>`).join('')}</div>
    <div class="duo">${[5, 15, 30].map(n => `<button class="btn ${n === 15 ? 'p' : ''}" data-a="qgo" data-n="${n}">${n} min</button>`).join('')}</div>
    <button class="btn g" data-a="close">Close</button>`);
}

export function quickShow() {
  const left = Math.max(1, Math.round((quick.until - Date.now()) / 60e3));
  const c = quickCandidates(Math.min(left, quick.min), quick.place, quick.energy).filter(p => !quick.seen.includes(p.type + p.id));
  if (!c.length) {
    setQuick(null);
    sheet(`<h2>Nothing small fits right now.</h2><p class="m">A breather counts too. If something’s on your mind, tap the mic.</p><button class="btn g" data-a="close">Close</button>`);
    return;
  }
  const p = quick.cur = c[0]; quick.seen.push(p.type + p.id);
  const canSwap = quick.swaps < 2 && c.length > 1; // never more than 2 swaps: picking is the hard part
  sheet(`<p class="m small">${quick.energy === 'low' ? 'Low energy is fine. Here’s something tiny.' : `You’ve got about ${left} minutes. Here’s one small thing.`}</p>
    <h2>${esc(p.look ? `Just look at it: ${p.title}` : p.title)}</h2>
    <p class="m small">${esc([p.look ? '2 min, no need to finish' : p.partial ? `Just the first ${left} min` : `${p.min} min`, p.sub].filter(Boolean).join(' · '))}</p>
    <button class="btn p" data-a="qstart">Start</button>
    ${canSwap ? `<button class="btn" data-a="qswap">Something else</button>` : ''}
    <button class="btn g" data-a="close">Not now</button>`);
}

export function afterQuick() {
  if (!quick) return;
  const left = Math.floor((quick.until - Date.now()) / 60e3);
  if (left < 5) { setQuick(null); return; }
  quick.min = left; quick.swaps = 0;
  sheet(`<h2>Nice. That counts.</h2><p class="m">About ${left} minutes left. Another small one, or a breather?</p>
    <button class="btn p" data-a="qmore">Another small one</button>
    <button class="btn g" data-a="qend">A breather</button>`);
}
