// The card after a step.
import { niceDay } from '../../core/dates.js';
import { esc } from '../../core/text.js';
import { stepDay } from '../../planning/roadmap.js';
import { autoClose, sheet } from '../sheet.js';

// The calm card after a step: what was done, the progress, and at most one quiet way to keep going.
export function showDoneCard(t, { s, from, to, nx, multi }) {
  const d = nx && stepDay(t, nx);
  sheet(`<div class="donecard"><div class="ok" aria-hidden="true"></div>
    <h2>${nx || !multi ? esc(s.t) : 'Finish line ✓'}</h2>
    ${multi ? `<p class="m small goal">${esc(t.title)} · ${from}% → ${to}%</p><div aria-hidden="true" class="bar"><span data-w="${from}"></span></div>` : ''}
    <button class="btn p" data-a="close">Nice ✓</button>
    ${nx && !nx.wait ? `<button class="link quiet" data-a="nextnow" data-id="${t.id}">Keep going: ${esc(nx.t)} · ${nx.min} min</button>`
    : nx ? `<p class="m small next">Next: check ${esc(nx.t)} · ${d ? niceDay(d) : 'soon'}</p>` : ''}</div>`); // the reward first, with no new demand; more is a quiet option
  autoClose('.donecard', 6000);
  document.querySelectorAll('#sheet [data-w]').forEach(el => { el.style.width = Math.round(+el.dataset.w) + '%'; setTimeout(() => { el.style.width = to + '%'; }, 60); });
}
