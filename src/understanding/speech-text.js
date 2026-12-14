// Cleans up dictated text.
import { offlineSort } from './offline-sort.js';
import { quickParse } from './quick-parse.js';

export const DANGLING = /\b(to|and|the|a|at|on|for|my|remind me|add|about|that|then|also|um|uh)$/i;

export function shortThing(text) {
  const t = text.trim();
  if (!t || t.split(/\s+/).length > 14 || DANGLING.test(t.replace(/[.!?,]+$/, ''))) return false;
  return !!quickParse(t) || offlineSort(t).length === 1;
}

export const joinText = (a, b) => [a.trim(), b.trim()].filter(Boolean).join(' ');

// Some Android phones repeat earlier words in later results; keep the longer one instead of doubling.
export const merge = (acc, t) => { const A = acc.toLowerCase(), T = t.toLowerCase(); return !A ? t : T.startsWith(A) ? t : A.endsWith(T) ? acc : acc + ' ' + t; };
