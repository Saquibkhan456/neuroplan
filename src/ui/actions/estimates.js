// Time estimates.
import { curStep } from '../../domain/rules.js';
import { estimate } from '../../learning/estimates.js';
import { find } from '../../storage/items.js';
import { save } from '../../storage/store.js';
import { $ } from '../dom.js';
import { render } from '../router.js';
import { estSheet } from '../sheets/estimate.js';

export const estimatesActions = {
    est: el => { const t = find(el.dataset.id); if (t) estSheet(t); },
    estmin: el => {
      const t = find(el.dataset.id), s = t && curStep(t); if (!s) return;
      const n = estimate(s).n;
      s.min = +el.dataset.d > 0 ? Math.min(120, n < 5 ? 5 : n + 5) : Math.max(2, n > 5 ? Math.max(5, n - 5) : 2);
      s.own = true; save(); render();
      $('#sheet .estnum').textContent = `${s.min} min`; $('#sheet .estwhy').textContent = estimate(s).why;
    },
};
