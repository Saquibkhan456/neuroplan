// Where a time estimate comes from, and correcting it.
import { curStep } from '../../domain/rules.js';
import { estimate } from '../../learning/estimates.js';
import { sheet } from '../sheet.js';

export function estSheet(t) {
  const s = curStep(t); if (!s || s.wait) return;
  const e = estimate(s);
  sheet(`<h2>How long?</h2><p class="m small estwhy">${e.why}</p>
    <div class="estrow"><button class="btn" data-a="estmin" data-id="${t.id}" data-d="-1" aria-label="Less time">−</button><b class="estnum" aria-live="polite">${e.n} min</b><button class="btn" data-a="estmin" data-id="${t.id}" data-d="1" aria-label="More time">+</button></div>
    <button class="btn p" data-a="close">Okay</button>`);
}
