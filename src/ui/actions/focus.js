// The focus timer.
import { setQuick } from '../../action/time-suggestions.js';
import { completePick } from '../../app/complete.js';
import { curStep } from '../../domain/rules.js';
import { find } from '../../storage/items.js';
import { save } from '../../storage/store.js';
import { $ } from '../dom.js';
import { render } from '../router.js';
import { closeSheet, setPendingUndo } from '../sheet.js';
import { closeFocus, focusMin, focusPick, focusStart, openFocus, pauseSheet, setFocusStart } from '../sheets/focus.js';
import { afterQuick } from '../sheets/quick.js';
import { toast } from '../toast.js';

export const focusActions = {
    start: el => openFocus(find(el.dataset.id)),
    fdone: () => { const m = focusMin(); closeFocus(); if (focusPick) completePick(focusPick, false, m); afterQuick(); },
    fpart: () => { const m = focusMin(); closeFocus(); if (focusPick) completePick(focusPick, true, m); afterQuick(); },
    fclose: () => { const m = focusMin(); closeFocus(); setQuick(null); pauseSheet(focusPick, m); },
    pausesave: el => { const t = find(el.dataset.id), s = t && curStep(t), v = ($('#pickup')?.value || '').trim().slice(0, 120); if (s) { if (v) s.pickup = v; else delete s.pickup; save(); render(); } closeSheet(); if (v) toast('Saved. It’ll say “Pick up” next time.'); },
    // "Not now" asks why, in one optional tap. Each answer gets its own kind of help.
    // From "just look" straight into the real step: the timer keeps counting, the real Done is back.
    lookreal: () => { const p = focusPick, t = p && find(p.id), st = focusStart; if (!t || t.kind !== 'todo') return; openFocus(t); setFocusStart(st); },
    nextnow: el => { const t = find(el.dataset.id); setPendingUndo(null); closeSheet(); if (t) openFocus(t); },
};
