// Setting reminders up on the phone.
import { checkHealth } from '../../app/nudges.js';
import { BRANDS, BRAND_OK, brandOf, health } from '../../app/nudge-health.js';
import { state } from '../../storage/store.js';
import { sheet } from '../sheet.js';

export function nudgeSheet(note = '') {
  const h = health; if (!h) { checkHealth().then(() => health && nudgeSheet(note)); return; }
  const b = brandOf(), bOk = localStorage.getItem(BRAND_OK) === '1';
  const rows = [
    [h.notifications && state.nudges, 'Allow notifications', 'So a nudge can show up at all.', 'notes'],
    ...(h.exact ? [] : [[false, 'Allow nudges on time', 'Otherwise they can come late.', 'exact']]),
    [h.battery, 'Let NeuroPlan run in the background', 'Some phones hold nudges back for hours to save battery. NeuroPlan uses almost none.', 'battery'],
    ...(b ? [[bOk, `Extra for ${BRANDS[b][0]} phones`, BRANDS[b][1], 'brand']] : []),
  ];
  const left = rows.filter(r => !r[0]).length;
  sheet(`<div class="nudgeset"><h2>${left ? 'Make sure nudges reach you' : 'All set ✓'}</h2>
    <p class="m small">${note || (left ? `${left} quick switch${left === 1 ? '' : 'es'}. Each one opens the right place; come back here after.` : 'Your phone will let nudges through.')}</p>
    ${rows.map(([ok, t, sub, w], i) => `<div class="tick ${ok ? 'done' : ''}"><span class="ring">${ok ? '✓' : i + 1}</span><div><b>${t}</b><small>${sub}</small></div>
      ${ok ? '' : `<button class="btn sm" data-a="nfix" data-w="${w}">${w === 'brand' ? 'Open' : 'Allow'}</button>`}</div>
      ${w === 'brand' && !ok ? `<button class="link inline" data-a="nbrandok">I’ve done that</button>` : ''}`).join('')}
    ${state.nudges && h.notifications ? `<button class="btn g" data-a="ntest">Send a test nudge</button>` : ''}
    <button class="btn ${left ? 'g' : 'p'}" data-a="close">${left ? 'Later' : 'Done'}</button></div>`);
}
