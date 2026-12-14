// Remembers a running timer, so minutes count even if the app was closed.

export const FOCUS_KEY = 'neuroplan.focus';

// Minutes on the timer for this item, if one was running (even if the app was closed since). Clears it.
export function focusTook(id) {
  let f = null; try { f = JSON.parse(localStorage.getItem(FOCUS_KEY)); } catch {} localStorage.removeItem(FOCUS_KEY);
  const m = f && f.id === id ? Math.round((Date.now() - f.at) / 60e3) : 0;
  return m >= 1 && m <= 240 ? m : undefined;
}
