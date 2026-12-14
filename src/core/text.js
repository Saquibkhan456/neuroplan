// Small text and number helpers.
import { isDay } from './dates.js';

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export const cap1 = s => s ? s[0].toUpperCase() + s.slice(1) : s;

// ---------- data checks ----------
// Everything loaded (from this phone or a backup file) is rebuilt field by field,
// so a broken or tampered file can never crash the app or inject HTML.
export const clipStr = (s, n = 160) => (typeof s === 'string' ? s : typeof s === 'number' ? String(s) : '').trim().slice(0, n);

export const clampInt = (n, lo, hi, d) => { n = Math.round(+n); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d; };

export const dayOrNull = k => isDay(k) ? k : null;

export const plainQuotes = s => s.replace(/[‘’]/g, "'"); // phone keyboards type ’ (the word rules below expect ')

export const joinAnd = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
