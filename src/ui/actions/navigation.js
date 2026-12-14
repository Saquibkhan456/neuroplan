// Moving around and undo.
import { $ } from '../dom.js';
import { go, render } from '../router.js';
import { ovOpen, setOvOpen } from '../screens/overview.js';
import { closeSheet } from '../sheet.js';
import { closeFocus } from '../sheets/focus.js';
import { hideUndoBar, lastUndo, setLastUndo } from '../toast.js';

export const navigationActions = {
    go: el => { closeSheet(); go(el.dataset.v); },
    ovtile: el => { setOvOpen(ovOpen === el.dataset.k ? '' : el.dataset.k); render(); },
    close: closeSheet,
    undo: () => { const u = lastUndo; $('#toast').hidden = true; hideUndoBar(); setLastUndo(null); if (u) { closeSheet(); if (!$('#focus').hidden) closeFocus(); } u && u(); },
};
