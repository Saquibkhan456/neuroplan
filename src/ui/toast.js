// Short messages and Undo.
import { esc } from '../core/text.js';
import { save, state } from '../storage/store.js';
import { $ } from './dom.js';
import { render } from './router.js';

export let toastTimer;

export function toast(msg, undo, extra = '') {
  const t = $('#toast');
  t.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button data-a="undo">Undo</button>' : ''}${extra}`;
  t.hidden = false; lastUndo = undo || null;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; lastUndo = null; }, undo ? (msg.length > 70 ? 9000 : 6000) : 3000);
}

export let lastUndo = null;

// A small "Done ✓ · Undo" bar at the bottom for 5 seconds (instead of an Undo button in the card).
export let undoTimer = null;

export function undoBar(undo) {
  let u = $('#undobar'); if (!u) { u = document.createElement('div'); u.id = 'undobar'; u.className = 'undobar'; u.setAttribute('role', 'status'); document.body.appendChild(u); }
  u.innerHTML = `<span>Done ✓</span><button class="link" data-a="undo">Undo</button>`; u.classList.remove('out'); u.hidden = false; lastUndo = undo;
  clearTimeout(undoTimer); undoTimer = setTimeout(() => { u.classList.add('out'); undoTimer = setTimeout(() => { u.hidden = true; if (lastUndo === undo) lastUndo = null; }, 400); }, 5000);
}

export const hideUndoBar = () => { const u = $('#undobar'); if (u) u.hidden = true; clearTimeout(undoTimer); };

export const undoable = (msg, before, extra) => toast(msg, () => { const b = JSON.parse(before); state.items = b.items; state.today = b.today; state.events = b.events; save(); render(); }, extra);
export const setLastUndo = v => { lastUndo = v; };
