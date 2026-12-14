// Focus handling for layers on top of the screen.
import { $ } from './dom.js';

// ---------- sheets, focus, toast ----------
// Dialog focus: on open, focus moves into the sheet or timer and the page behind goes inert
// (Tab and screen readers can't reach it). On close, focus goes back to what opened it.
let modalReturn = null, modalKey = null;

export const layerOpen = () => !$('#sheet').hidden || !$('#focus').hidden;

export function modalSync() {
  const f = $('#focus'), s = $('#sheet'), top = !f.hidden ? f : !s.hidden ? s : null;
  $('#main').inert = $('#nav').inert = !!top;
  s.inert = top === f && !s.hidden; // the timer sits above a sheet
}

export function modalOpen(el) {
  const a = document.activeElement;
  if (!modalReturn && a && a !== document.body && !a.closest('#sheet, #focus, #toast')) { modalReturn = a; modalKey = { a: a.dataset.a, id: a.dataset.id }; }
  modalSync(); el.focus({ preventScroll: true });
}

export function modalClosed() {
  modalSync();
  setTimeout(() => { // after any re-render; skip if another sheet or the timer opened meanwhile
    if (layerOpen() || !modalReturn) return;
    let el = modalReturn.isConnected && !modalReturn.closest('[inert], [hidden]') ? modalReturn : null;
    if (!el && modalKey.a) el = document.querySelector(`:is(#main, #nav) [data-a="${CSS.escape(modalKey.a)}"]${modalKey.id ? `[data-id="${CSS.escape(modalKey.id)}"]` : ''}`);
    (el || $('#main')).focus({ preventScroll: true });
    modalReturn = modalKey = null;
  }, 0);
}

export { modalReturn, modalKey };
