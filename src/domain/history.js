// What a history entry looks like, and how every step gets an id it keeps for life.
import { uid } from '../core/text.js';
import { BLOCKS, WAY_IDS, WHERE } from './kinds.js';

export const EVENT_MAX = 1000; // oldest entries fall off; about 100 KB at most

const EVENT_TYPES = ['done', 'started', 'notnow', 'reason', 'tried'];

export const isId = v => typeof v === 'string' && /^[\w-]{1,40}$/.test(v);

// Ids and numbers only, never words: deleting what you said leaves nothing of it here.
export function cleanEvents(arr) {
  return (Array.isArray(arr) ? arr : []).filter(e => e && EVENT_TYPES.includes(e.type) && isId(e.taskId) && +e.at > 0 && (e.type !== 'tried' || WAY_IDS.includes(e.way))).slice(-EVENT_MAX).map(e => ({
    at: +e.at, type: e.type, taskId: e.taskId,
    ...(isId(e.stepId) ? { stepId: e.stepId } : {}),
    ...(+e.planned > 0 ? { planned: Math.min(600, Math.round(+e.planned)) } : {}),
    ...(+e.minutes > 0 ? { minutes: Math.min(600, Math.round(+e.minutes)) } : {}),
    ...(WHERE.includes(e.where) ? { where: e.where } : {}),
    ...(BLOCKS.some(b => b[0] === e.reason) ? { reason: e.reason } : {}),
    ...(e.type === 'tried' ? { way: e.way } : {}),
  }));
}

// Steps are made in several places; this gives an id to any that lacks one, and never changes an existing one.
export function giveStepIds(items) {
  const seen = new Set();
  for (const it of items) for (const s of it.steps || []) {
    if (!isId(s.id) || seen.has(s.id)) s.id = uid();
    seen.add(s.id);
  }
}
