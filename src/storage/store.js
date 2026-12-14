// The one copy of the data: load, save, daily backups, rescue of unreadable data.
import { giveStepIds } from '../domain/history.js';
import { today } from '../core/dates.js';
import { defaults, sanitizeState } from '../domain/schema.js';

// ---------- storage ----------
export const KEY = 'neuroplan.v2';

// Safety net: never start empty over data we couldn't read. Keep a rescue copy and use the newest automatic backup.
const BACKUPS = 'neuroplan.backups', RESCUE = 'neuroplan.rescue';

export const readBackups = () => { try { const b = JSON.parse(localStorage.getItem(BACKUPS)); return Array.isArray(b) ? b.filter(x => x && x.state && Array.isArray(x.state.items)) : []; } catch { return []; } };

export let loadProblem = ''; // '' | 'restored' | 'kept' (shown once, calmly, after start)

export let state = (() => {
  const raw = localStorage.getItem(KEY);
  if (raw == null) return defaults();
  try { const s = JSON.parse(raw); if (s && s.v === 2 && Array.isArray(s.items)) return { ...defaults(), ...s, ai: { ...defaults().ai, ...(s.ai || {}) } }; } catch {}
  try { localStorage.setItem(`${RESCUE}.${Date.now()}`, raw); } catch {} // unreadable, or from a newer version: keep it untouched
  const b = readBackups()[0];
  if (b) { loadProblem = 'restored'; return { ...defaults(), ...b.state }; }
  loadProblem = 'kept'; return defaults();
})();

// One automatic backup a day (the state as the day began), last 7 days, never with the AI key.
export function autoBackup() {
  const k = today(), list = readBackups();
  if (list[0]?.day === k || !state.items.length) return; // nothing to keep, or already kept today
  const snap = { ...state, events: undefined, ai: { ...state.ai, key: '' }, draft: '', pending: null };
  list.unshift({ day: k, n: state.items.length, state: snap });
  for (let keep = 7; keep > 0; keep--) { try { localStorage.setItem(BACKUPS, JSON.stringify(list.slice(0, keep))); return; } catch {} } // phone storage full: keep fewer
}

export const save = () => { giveStepIds(state.items); autoBackup(); localStorage.setItem(KEY, JSON.stringify(state)); window.NPNative?.changed(); }; // the Android app re-plans its nudges

// Safety: wipe the API key left behind by the old version (v0.5), so the key lives in one place only.
try { const old = JSON.parse(localStorage.getItem('neuroplan.v1')); if (old?.ai?.key) { old.ai.key = ''; old.ai.enabled = false; localStorage.setItem('neuroplan.v1', JSON.stringify(old)); } } catch {}

state = sanitizeState(state); save();

export const snapshot = () => JSON.stringify({ items: state.items, today: state.today, events: state.events });

export { BACKUPS, RESCUE };
export const setState = v => { state = v; };
