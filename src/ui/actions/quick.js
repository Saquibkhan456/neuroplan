// "I have some time".
import { quick, quickEnergy, quickPlace, setQuick, setQuickEnergy, setQuickPlace, setQuickPlaceAt } from '../../action/time-suggestions.js';
import { go } from '../router.js';
import { closeSheet } from '../sheet.js';
import { startFocus } from '../sheets/focus.js';
import { quickSheet, quickShow } from '../sheets/quick.js';
import { toast } from '../toast.js';

export const quickActions = {
    quick: () => quickSheet(),
    qplace: el => {
      setQuickPlace(el.dataset.p); setQuickPlaceAt(Date.now());
      document.querySelectorAll('.sheet-body [data-a="qplace"]').forEach(b => { const on = b === el; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
    },
    qgo: el => { const n = +el.dataset.n; setQuickPlaceAt(Date.now()); setQuick({ min: n, place: quickPlace, energy: quickEnergy, until: Date.now() + n * 60e3, seen: [], swaps: 0 }); quickShow(); },
    qenergy: el => {
      setQuickEnergy(el.dataset.e); setQuickPlaceAt(Date.now());
      document.querySelectorAll('.sheet-body [data-a="qenergy"]').forEach(b => { const on = b === el; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
    },
    qswap: () => { if (!quick) return; quick.swaps++; quickShow(); },
    qstart: () => {
      if (!quick?.cur) return;
      const left = Math.max(1, Math.round((quick.until - Date.now()) / 60e3)), p = quick.cur;
      if (p.type === 'list') { setQuick(null); closeSheet(); go('l/' + p.id); return; }
      if (p.look) { startFocus({ ...p, partial: true, look: true, title: `Just look at it: ${p.title}` }, 2); return; }
      startFocus(p, p.partial ? left : Math.max(1, Math.min(p.min, left)));
    },
    qmore: () => { if (quick) quickShow(); },
    qend: () => { setQuick(null); closeSheet(); toast('Enjoy the breather.'); },
};
