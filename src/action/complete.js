// Ticking a step off.
import { record } from '../learning/history.js';
import { today } from '../core/dates.js';
import { curStep, pct } from '../domain/rules.js';
import { countToday } from '../planning/today.js';

// Ticks off the current step. Changes data only; saving and showing it is the caller's job.
export function completeStep(t, took) {
  const s = curStep(t); if (!s) return null;
  const from = pct(t);
  s.done = true; s.doneOn = today(); if (took >= 1) s.took = took; t.skips = 0; t.snooze = null;
  record('done', t, s, { minutes: took });
  countToday().n++;
  return { s, from, to: pct(t), nx: curStep(t), multi: t.steps.length > 1 };
}
