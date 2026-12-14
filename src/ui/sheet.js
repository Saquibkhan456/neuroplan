// The bottom sheet.
import { $ } from './dom.js';
import { modalClosed, modalOpen } from './modal.js';
import { undoBar } from './toast.js';

export function sheet(html) {
  const s = $('#sheet'), b = s.querySelector('.sheet-body'); b.innerHTML = html; s.hidden = false;
  b.setAttribute('aria-label', b.querySelector('h2')?.textContent || 'NeuroPlan');
  modalOpen(b);
}

export function closeSheet() {
  const s = $('#sheet'); if (s.hidden) return;
  const u = s.querySelector('.donecard') && pendingUndo; pendingUndo = null;
  s.hidden = true; modalClosed();
  if (u) undoBar(u);
}

export let pendingUndo = null;

// Close a calm sheet by itself after a while, unless the person has touched it.
export function autoClose(sel, ms) {
  const el = $('#sheet ' + sel); if (!el) return;
  let touched = false; el.addEventListener('pointerdown', () => { touched = true; }, { once: true });
  setTimeout(() => { if (!touched && el.isConnected && !$('#sheet').hidden) closeSheet(); }, ms);
}
export const setPendingUndo = v => { pendingUndo = v; };
