// Passed dates, welcome back, weekly card.
import { niceDay, today } from '../../core/dates.js';
import { find } from '../../storage/items.js';
import { save, state } from '../../storage/store.js';
import { render } from '../router.js';
import { WEEK_SEEN } from '../screens/today.js';
import { openFocus } from '../sheets/focus.js';
import { toast } from '../toast.js';

export const recoveryActions = {
    nodue: el => { const t = find(el.dataset.id); if (!t) return; t.due = null; save(); render(); toast('Okay. No date. It goes at its own pace.'); },
    setdue: el => { const t = find(el.dataset.id); if (!t) return; t.due = el.dataset.d; save(); render(); toast(`Okay. New finish: ${niceDay(t.due)}. Still on track.`); },
    weekok: () => { localStorage.setItem(WEEK_SEEN, today()); render(); },
    backstart: el => { state.back = ''; save(); const it = find(el.dataset.id); render(); if (it) openFocus(it); },
    backok: () => { state.back = ''; save(); render(); },
};
