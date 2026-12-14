// Talking, sorting and checking.
import { sortDump } from '../../app/capture.js';
import { autoTimer, freshDraft, listening, setAutoSave, startListening, stopListening } from '../../app/voice.js';
import { today } from '../../core/dates.js';
import { convert } from '../../domain/factory.js';
import { piecesOn } from '../../planning/roadmap.js';
import { whenBack } from '../../planning/when-back.js';
import { addItems, keepWords } from '../../storage/items.js';
import { save, snapshot, state } from '../../storage/store.js';
import { $ } from '../dom.js';
import { go, render, view } from '../router.js';
import { closeSheet } from '../sheet.js';
import { fixSheet } from '../sheets/edit.js';
import { toast, undoable } from '../toast.js';

export const captureActions = {
    talk: () => {
      closeSheet();
      if (view === 'dump') { clearTimeout(autoTimer); if (listening) { setAutoSave(false); stopListening(); } else startListening(); return; }
      // Start in the tap itself so the browser allows the microphone.
      freshDraft();
      setAutoSave(!state.draft.trim()); // only for a fresh capture, not when adding to an earlier ramble
      const ok = startListening(); go(ok ? 'dump' : 'dump/type');
    },
    // Cancel clears the box (with Undo, in case it was a long ramble).
    cancel: async () => {
      await stopListening();
      const had = state.draft; state.draft = ''; state.draftAt = 0; save(); go('today');
      if (had.trim()) toast('Cleared.', () => { state.draft = had; state.draftAt = Date.now(); save(); go('dump/type'); });
    },
    sort: async () => { await stopListening(); const ta = $('#dumpText'); if (ta) state.draft = ta.value; save(); sortDump(); },
    redo: () => { state.pending = null; save(); go('dump'); },
    fix: el => fixSheet(+el.dataset.i),
    setkind: el => { const i = +el.dataset.i; state.pending[i] = convert(state.pending[i], el.dataset.k); save(); closeSheet(); render(); },
    drop: el => { state.pending.splice(+el.dataset.i, 1); save(); closeSheet(); render(); },
    accept: () => {
      const before = snapshot();
      const add = addItems(state.pending); keepWords(add, state.pendingSaid); state.pending = null; state.pendingSaid = ''; state.draft = ''; save();
      go('today');
      // Proof for the whole batch: everything is saved, and here's what comes first.
      const firsts = add.filter(i => i.kind === 'todo' || i.kind === 'habit' || i.kind === 'chore').map(i => ({ i, w: whenBack(i) })).filter(x => x.w);
      const order = piecesOn(today()).map(p => p.t.id), rank = x => { const n = order.indexOf(x.i.id); return n < 0 ? 1e9 : n; };
      firsts.sort((a, b) => rank(a) - rank(b)); // same order as Today shows them
      const next = firsts.find(x => x.w.step) || firsts[0];
      undoable(`Handled ✓ ${add.length} thing${add.length === 1 ? '' : 's'} saved.${next ? ` First up ${next.w.at}: ${next.w.step || next.i.title}.` : ' Nothing to hold in your head now.'}`, before);
    },
};
