// Facts about one item: is it due, what is its current step, how far along is it.
import { addDays, daysBetween, parseDay, today } from '../core/dates.js';

// ---------- item logic ----------
export const habitDue = (h, k) => !h.days?.length || h.days.includes(parseDay(k).getDay());

export const habitMissedYesterday = h => {
  const y = addDays(today(), -1);
  return h.created < today() && habitDue(h, y) && !h.log?.[y] && !h.log?.[today()];
};

export const choreAge = c => c.last ? daysBetween(c.last, today()) : c.every; // never done: treat as due

export const choreDue = c => choreAge(c) >= c.every;

export const choreFresh = c => Math.max(0, Math.min(1, 1 - choreAge(c) / c.every));

export const realSteps = t => t.steps.filter(s => !s.wait);

export const todoDone = t => t.steps.every(s => s.done);

export const curStep = t => t.steps.find(s => !s.done);

export function byPriority(a, b) {
  return (a.due || '9999') < (b.due || '9999') ? -1 : (a.due || '9999') > (b.due || '9999') ? 1
    : (a.skips || 0) - (b.skips || 0) || (a.created < b.created ? -1 : 1);
}

export const pieceMin = s => s.wait ? 5 : s.min;

// Each piece is an equal share of the goal, so even the 2-minute first piece is a real jump.
// Time put in before a pause moves a piece a little too (never all the way).
export const pct = (t, plus) => Math.min(100, Math.round(100 * t.steps.reduce((n, s) => n + (s.done || s === plus ? 1 : Math.min(0.8, (s.spent || 0) / (pieceMin(s) || 1))), 0) / (t.steps.length || 1)));

// "On track for Fri". If a real deadline is tight, say so kindly and honestly. Never quietly move it.
// Hard dates (set by someone else: tax, bills, forms, renewals) never get a later date offered. Soft ones can breathe.
export const HARD_RE = /\b(tax|bill|pay|rent|fine|fee|renew|passport|visa|licen[cs]e|form|application|apply|submit|deadline|exam|interview|flight|council|bank|insurance|court|deposit|invoice|return)\b/i;

export const isHard = t => typeof t.hard === 'boolean' ? t.hard : HARD_RE.test(`${t.title} ${t.why || ''}`);
