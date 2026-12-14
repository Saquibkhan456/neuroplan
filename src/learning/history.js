// The history of what actually happened. Strategy and learning will read this.
import { EVENT_MAX } from '../domain/history.js';
import { state } from '../storage/store.js';

// type: done | started | notnow | reason | tried (with way). The caller saves.
export function record(type, t, s, extra = {}) {
  const e = { at: Date.now(), type, taskId: t.id, ...(s ? { stepId: s.id, planned: s.min, where: s.where } : {}), ...extra };
  if (!(e.minutes > 0)) delete e.minutes;
  state.events = [...(state.events || []), e].slice(-EVENT_MAX);
}

// Un-ticking means it did not happen: drop the latest matching entry.
// A tap on a kind of help. Buttons that offer help carry data-way.
export const tried = (el, t, s) => { if (t && el?.dataset.way) record('tried', t, s, { way: el.dataset.way }); };

export function unrecord(type, t, s) {
  const list = state.events || [];
  for (let i = list.length - 1; i >= 0; i--) {
    const e = list[i];
    if (e.type === type && e.taskId === t.id && e.stepId === s?.id) { state.events = [...list.slice(0, i), ...list.slice(i + 1)]; return; }
  }
}
