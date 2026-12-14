// Today's reminders and your hours.
import { WD, niceTime, toHM, today } from '../../core/dates.js';
import { esc } from '../../core/text.js';
import { planDay } from '../../planning/day.js';
import { NATIVE } from '../../platform/env.js';
import { state } from '../../storage/store.js';
import { dayLine } from '../screens/settings.js';
import { sheet } from '../sheet.js';

export function planSheet() {
  if (!state.day.set) return daySheet(true);
  const { plan, left } = planDay(today());
  const rows = plan.map(p => `<div class="prow"><span class="ptime">${niceTime(toHM(p.at))}</span><div><b>${esc(p.title)}</b>
    <small>${esc([`${p.min} min`, p.note].filter(Boolean).join(' · '))}</small></div></div>`).join('');
  sheet(`<h2>${plan.length ? 'Your nudges for today' : 'Nothing to nudge about today'}</h2>
    ${plan.length ? `<p class="m small">${NATIVE && state.nudges ? 'Your phone buzzes once in the morning, and at times you set yourself. The rest waits quietly here.' : 'Your phone buzzes at each time.'}</p><div class="plan">${rows}</div>` : `<p class="m small">Nothing is due, or there’s no free time left today.</p>`}
    ${left.length ? `<p class="m small">${left.length} more didn’t fit. That’s fine, they’ll wait.</p>` : ''}
    ${!NATIVE && !state.loopAdded ? `<p class="m small">Also adds a daily ${niceTime(state.day.start)} nudge to set the next day’s reminders.</p>` : ''}
    ${NATIVE ? (state.nudges ? '' : `<button class="btn p" data-a="remind">Turn on nudges</button><p class="m small">Every day, from now on. One calm buzz each morning, plus the times you set. Never a repeat.</p>`)
      : plan.length || !state.loopAdded ? `${state.calDay === today() ? `<button class="btn" data-a="remind">Add again (only if things changed)</button>` : `<button class="btn p" data-a="remind">Add to my calendar</button>`}` : ''}
    <button class="link quiet" data-a="day">${esc(dayLine())} · change</button>
    <button class="btn g" data-a="close">Close</button>`);
}

export function daySheet(thenPlan) {
  const D = state.day;
  sheet(`<h2>When are you busy?</h2><p class="m small">So reminders land in your free time. Change it any time in Settings.</p>
    <div class="two"><label class="field">Day starts<input type="time" id="dStart" value="${D.start}"></label><label class="field">Day ends<input type="time" id="dEnd" value="${D.end}"></label></div>
    <div class="two"><label class="field">Work starts<input type="time" id="wStart" value="${D.workStart}"></label><label class="field">Work ends<input type="time" id="wEnd" value="${D.workEnd}"></label></div>
    <div class="two"><label class="field">Lunch break<input type="time" id="lStart" value="${D.lunchStart}"></label><label class="field">until<input type="time" id="lEnd" value="${D.lunchEnd}"></label></div>
    <p class="m small">Lunch on work days can hold one quick call or email. Clear it if you’d rather not.</p>
    <p class="small"><b>Work days</b></p>
    <div class="chips">${[1, 2, 3, 4, 5, 6, 0].map(d => `<button class="chip ${D.workDays.includes(d) ? 'on' : ''}" data-a="wday" data-d="${d}" aria-pressed="${D.workDays.includes(d)}">${WD[d]}</button>`).join('')}</div>
    <button class="btn p" data-a="daysave" data-then="${thenPlan ? '1' : ''}">Looks right</button>
    <button class="btn g" data-a="close">Close</button>`);
}
