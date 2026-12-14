// One goal as a path.
import { niceDay, today } from '../../core/dates.js';
import { esc } from '../../core/text.js';
import { curStep, isHard, pct, todoDone } from '../../domain/rules.js';
import { estTxt, estimate } from '../../learning/estimates.js';
import { roadmap, stepDay } from '../../planning/roadmap.js';
import { state } from '../../storage/store.js';
import { param } from '../router.js';
import { trackHtml } from './today.js';
import { kindChips, linkBtn, saidHtml } from '../sheets/edit.js';

export function vPath() {
  const t = state.items.find(i => i.id === param && i.kind === 'todo');
  if (!t) return `<h1>Not found</h1><button class="btn" data-a="go" data-v="plans">Back to plans</button>`;
  const cur = curStep(t);
  return `<button class="link" data-a="go" data-v="plans" aria-label="Back to plans">‹ Plans</button>
    <h1>${esc(t.title)}</h1><p class="m">${pct(t)}% of the way there</p><div aria-hidden="true" class="bar"><span data-w="${pct(t)}"></span></div>${trackHtml(t)}
    <div class="path">
      ${t.steps.map((s, i) => { const d = !s.done ? stepDay(t, s) : null;
        return `<button class="node ${s.done ? 'done' : s === cur ? 'now' : 'later'} ${s.wait ? 'wait' : ''}" data-a="step" data-id="${t.id}" data-i="${i}">
        <span class="dot"></span><span>${s === cur ? '<span class="tag">You’re here</span>' : ''}<b>${esc(s.t)}</b>
        <small>${s.wait ? `about ${s.wait >= 14 ? Math.round(s.wait / 7) + ' weeks' : s.wait + ' days'}${s.until && !s.done ? ` · check ${niceDay(s.until)}` : ''}` : s.done ? `${s.min} min` : `${estTxt(s)}, ${estimate(s).how}`}${d && d !== today() ? ` · ${niceDay(d)}` : ''}</small></span></button>`; }).join('')}
      ${!todoDone(t) && (t.due || roadmap().finish[t.id]) ? `<div class="node finish"><span class="dot"></span><span><b>Finish line · ${niceDay(t.due || roadmap().finish[t.id])}</b></span></div>` : ''}
    </div>
    ${t.link ? linkBtn(t.link) : ''}
    <button class="btn g" data-a="editsteps" data-id="${t.id}">Edit steps</button>
    <label class="field">Finish by<input type="date" value="${t.due || ''}" data-change="due" data-id="${t.id}"></label>
    ${t.date ? `<div class="two"><label class="field">Remind me on<input type="date" value="${t.date}" data-change="field" data-f="date" data-id="${t.id}"></label>
      <label class="field">At<input type="time" value="${t.time || ''}" data-change="field" data-f="time" data-id="${t.id}"></label></div>` : ''}
    ${t.due ? `<label class="toggle"><input type="checkbox" ${isHard(t) ? 'checked' : ''} data-change="hard" data-id="${t.id}"><span><b>This date can’t move</b><br><small>Like a tax or form deadline</small></span></label>` : ''}
    <label class="field">Name<input value="${esc(t.title)}" maxlength="120" data-change="field" data-f="title" data-id="${t.id}"></label>
    ${saidHtml(t)}
    ${kindChips(t)}
    <p class="m small">Tap a step to tick it off.</p>
    <div class="sp"></div>
    <button class="btn g danger" data-a="del" data-id="${t.id}">Remove this plan</button>`;
}
