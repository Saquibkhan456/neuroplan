// The focus timer.
import { record } from '../../learning/history.js';
import { setQuick } from '../../action/time-suggestions.js';
import { esc } from '../../core/text.js';
import { curStep, pct, realSteps } from '../../domain/rules.js';
import { estimate, usualMin } from '../../learning/estimates.js';
import { FOCUS_KEY } from '../../learning/focus-record.js';
import { find } from '../../storage/items.js';
import { save } from '../../storage/store.js';
import { $ } from '../dom.js';
import { modalClosed, modalOpen } from '../modal.js';
import { render } from '../router.js';
import { closeSheet, sheet } from '../sheet.js';
import { linkBtn } from './edit.js';
import { toast } from '../toast.js';
import { TALKY } from '../../understanding/ai-smaller.js';

// ---------- focus timer (used by "Start" and by "I have some time") ----------
// A pick is one thing to do: { type: 'todo' | 'chore' | 'habit', id, title, sub, min, partial }
// partial = the step is longer than the time you have, so you just start it.
// The timer counts UP and softly fills toward the guess, then calmly carries on. Nothing to fail.
let focusTimer = null, focusPick = null, focusStart = 0;

export const focusMin = () => Math.round((Date.now() - focusStart) / 60e3);

export function startFocus(p, minutes) {
  focusPick = p; focusStart = Date.now();
  localStorage.setItem(FOCUS_KEY, JSON.stringify({ id: p.id, at: focusStart })); // so a Done from the notification still knows the minutes
  window.NPNative?.timer?.({ id: p.id, title: p.title, min: Math.max(1, minutes), startedAt: focusStart }); // the ongoing count-up notification
  const est = Math.max(1, minutes);
  $('#toast').hidden = true; closeSheet();
  const f = $('#focus');
  f.innerHTML = `<p class="m">${esc(p.sub || '')}</p><div class="sp"></div><h1>${esc(p.title)}</h1>${p.pickup ? `<p class="m small pickup">Pick up: ${esc(p.pickup)}</p>` : ''}${p.link ? linkBtn(p.link) : ''}${usualHtml(p.usual)}${p.talky ? `<p class="m small" id="fscriptbtn"><button class="link inline" data-a="script" data-id="${p.id}">Help me say it</button></p><div id="fscript" hidden></div>` : ''}
    <div class="clock up" id="clock"></div><div aria-hidden="true" class="bar soft"><span id="ffill"></span></div>
    <p class="m" id="fnote">${p.partial ? `Just the first ${minutes} minutes. Stopping after is fine.` : 'Two minutes is enough. Keep going only if you want to.'}</p><div class="sp"></div>
    ${p.look ? `<button class="btn p" data-a="fpart">I looked ✓</button><button class="btn" data-a="lookreal">I’m doing it now</button>` // a look counts as a start, never as finishing the step
      : p.partial ? `<button class="btn p" data-a="fdone">I finished it</button><button class="btn" data-a="fpart">I made a start</button>`
      : `<button class="btn p" data-a="fdone">Done</button>`}
    <button class="btn g" data-a="fclose">Pause here</button>`;
  f.hidden = false; modalOpen(f);
  let past = false;
  const tick = () => {
    const sec = Math.floor((Date.now() - focusStart) / 1e3), m = Math.floor(sec / 60), el = $('#clock'), fill = $('#ffill');
    if (el) el.textContent = m < 1 ? 'Just started' : `${m} min so far`;
    const f = Math.min(1, sec / (est * 60));
    if (fill) fill.style.width = Math.round(100 * f) + '%';
    if (el) el.style.setProperty('--p', f.toFixed(3)); // for the ring: 0 to 1 toward the guess
    if (!past && sec >= est * 60) { past = true; const n = $('#fnote'); if (n) n.textContent = `That was the ${est} min guess. No rush: carry on, or stop here.`; }
  };
  tick(); clearInterval(focusTimer); focusTimer = setInterval(tick, 1000);
}

export const usualHtml = u => u ? `<p class="m small usual">You usually take about ${u} min for things like this.</p>` : '';

export function openFocus(t) {
  const s = curStep(t); if (!s) return;
  setQuick(null);
  startFocus({ type: 'todo', id: t.id, title: s.t, sub: realSteps(t).length > 1 ? t.title : '', min: estimate(s).n, pickup: s.pickup, link: t.link, usual: s.own ? 0 : usualMin(s), talky: TALKY.test(s.t) }, estimate(s).n);
}

// "Pause here": the minutes count, the piece moves a little, and one optional line says where to pick up.
export function pauseSheet(p, m) {
  const it = p && find(p.id), s = it?.kind === 'todo' ? curStep(it) : null;
  if (!it || m < 1) { toast('Paused. It’s here when you’re ready.'); return; }
  if (!s) { toast(`${m} min done. That counts.`); return; }
  s.spent = (s.spent || 0) + m; it.skips = 0; record('started', it, s, { minutes: m }); save(); render();
  sheet(`<h2>${m} min done. That counts.</h2>${it.steps.length > 1 ? `<p class="m small">${esc(it.title)} is at ${pct(it)}% now.</p>` : ''}
    <label class="field">Where did you stop? (optional)<input id="pickup" maxlength="120" value="${esc(s.pickup || '')}" placeholder="Page 2, the address part"></label>
    <button class="btn p" data-a="pausesave" data-id="${it.id}">Okay</button>`);
}

export function closeFocus() { const f = $('#focus'); clearInterval(focusTimer); if (f.hidden) return; f.hidden = true; localStorage.removeItem(FOCUS_KEY); modalClosed(); window.NPNative?.timer?.(null); }

export { focusTimer, focusPick, focusStart };
export const setFocusStart = v => { focusStart = v; };
