// How long things really take, and where each estimate comes from.
import { state } from '../storage/store.js';

// ---------- honest time: say where the number comes from, and let it be corrected ----------
export function estimate(s) {
  if (s.own) return { n: s.min, how: 'you set it', why: 'You set this time.' };
  const u = usualMin(s);
  if (u) return { n: u, how: 'your usual', why: 'From how long similar steps really took you.' };
  return { n: s.min, how: 'a guess', why: 'A first guess for a step like this. Yours may differ.' };
}

export const estTxt = s => { const e = estimate(s); return e.how === 'a guess' ? `~${e.n} min` : `${e.n} min`; };

// "You usually take about 12 min": the middle of real times for similar steps (3 or more), never a judgement.
export function usualMin(s) {
  if (!s || s.wait) return 0;
  const xs = [];
  for (const t of state.items) if (t.kind === 'todo') for (const x of t.steps)
    if (x !== s && x.took && !x.wait && x.min >= s.min / 2 && x.min <= s.min * 2 && (s.where === 'any' || !x.where || x.where === s.where)) xs.push(x.took);
  if (xs.length < 3) return 0;
  xs.sort((a, b) => a - b); return Math.max(1, Math.round(xs[xs.length >> 1]));
}
