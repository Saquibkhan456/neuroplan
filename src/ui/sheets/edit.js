// Looking at and correcting one item.
import { niceDay, today } from '../../core/dates.js';
import { esc } from '../../core/text.js';
import { KINDS, ORDER } from '../../domain/kinds.js';
import { state } from '../../storage/store.js';
import { itemHint } from '../screens/capture.js';
import { sheet } from '../sheet.js';

export const linkBtn = u => `<a class="btn g" href="${esc(u)}" target="_blank" rel="noopener noreferrer">Open the link</a>`;

// Change what kind of thing something is, after saving it.
export const kindChips = it => `<p class="m small">Wrong kind? Change it to:</p><div class="chips">${['todo', 'habit', 'chore', 'event', 'park'].filter(k => k !== it.kind)
  .map(k => `<button class="chip" data-a="rekind" data-k="${k}" data-id="${it.id}"><i class="kdot k-${k}"></i>${KINDS[k].one}</button>`).join('')}</div>`;

export function fixSheet(i) {
  const it = state.pending[i];
  sheet(`<h2>${esc(it.title)}</h2><p class="m small">What kind of thing is this?</p>
    <div class="chips">${ORDER.map(k => `<button class="chip ${it.kind === k ? 'on' : ''}" data-a="setkind" data-i="${i}" data-k="${k}"><i class="kdot k-${k}"></i>${KINDS[k].one}</button>`).join('')}</div>
    <label class="field">Name<input value="${esc(it.title)}" data-change="rename" data-i="${i}" maxlength="120"></label>
    <button class="btn danger" data-a="drop" data-i="${i}">Remove it</button>
    <button class="btn g" data-a="close">Close</button>`);
}

export function itemSheet(it) {
  let body = `<h2>${esc(it.title)}</h2><p class="m small">${esc(itemHint(it))}</p>${saidHtml(it)}`;
  if (it.kind === 'habit') body += `<button class="btn p" data-a="habit" data-id="${it.id}">${it.log?.[today()] ? 'Mark as not done today' : 'Done today'}</button>
    <label class="field">Fixed time (optional)<input type="time" value="${it.time || ''}" data-change="habit-time" data-id="${it.id}"></label>`;
  if (it.kind === 'chore') body += `<button class="btn p" data-a="chore" data-id="${it.id}">${it.last === today() ? 'Mark as not done' : 'Done today'}</button>`;
  if (it.kind === 'event') body += `<div class="two"><label class="field">Day<input type="date" value="${it.date || ''}" data-change="field" data-f="date" data-id="${it.id}"></label>
    <label class="field">Time<input type="time" value="${it.time || ''}" data-change="field" data-f="time" data-id="${it.id}"></label></div>
    <button class="btn p" data-a="ics" data-id="${it.id}" ${it.date ? '' : 'disabled'}>Add to my calendar</button>`;
  if (it.kind === 'chore') body += `<label class="field">Every how many days?<input type="number" min="1" max="365" value="${it.every}" data-change="field" data-f="every" data-id="${it.id}"></label>`;
  if (it.kind === 'park') body += `<button class="btn" data-a="unpark" data-id="${it.id}">Make it a to-do</button>`;
  if (it.kind !== 'park') body += kindChips(it);
  body += `<label class="field">Name<input value="${esc(it.title)}" maxlength="120" data-change="field" data-f="title" data-id="${it.id}"></label>
    <button class="btn danger" data-a="del" data-id="${it.id}">Remove</button><button class="btn g" data-a="close">Close</button>`;
  sheet(body);
}

// Edit a plan's steps: change the words or minutes, clear one to remove it, or add one. Done steps stay as they are.
export function stepsSheet(t) {
  const row = (i, s) => `<div class="steprow"><input class="step-t" data-si="${i}" maxlength="160" value="${esc(s?.t || '')}" ${s ? '' : 'placeholder="Add a step"'} aria-label="Step">
    <input class="step-m" data-si="${i}" type="number" min="1" max="120" value="${s ? (s.wait ? '' : s.min) : 10}" ${s?.wait ? 'disabled' : ''} aria-label="Minutes"></div>`;
  sheet(`<h2>Edit steps</h2><p class="m small">Words and minutes. Clear a step to remove it.</p>
    ${t.steps.map((s, i) => s.done ? '' : row(i, s)).join('')}${row('new')}
    <button class="btn p" data-a="stepsave" data-id="${t.id}">Save</button><button class="btn g" data-a="close">Cancel</button>`);
}

export const saidHtml = it => {
  const n = it.src && state.notes.find(x => x.id === it.src);
  return n ? `<details class="park"><summary>What you said</summary><p class="said">“${esc(n.text)}”</p><p class="m small">Saved ${esc(niceDay(n.day))}. <button class="link inline" data-a="forget" data-id="${n.id}">Delete these words</button></p></details>` : '';
};
