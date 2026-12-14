// Finding and adding items, and the words they came from.
import { today } from '../core/dates.js';
import { uid } from '../core/text.js';
import { NOTE_LEN, NOTE_MAX, usedNotes } from '../domain/schema.js';
import { BACKUPS, readBackups, save, state } from './store.js';

// Save new things, merging list items into a list that already exists. Returns what was really added.
export function addItems(items) {
  const have = new Set(state.items.filter(i => i.kind !== 'todo' && i.kind !== 'list').map(i => i.kind + '|' + i.title.toLowerCase()));
  const added = [];
  for (const it of items) {
    if (it.kind === 'list') {
      const l = state.items.find(i => i.kind === 'list' && i.title.toLowerCase() === it.title.toLowerCase());
      if (l) {
        for (const x of it.items) { const old = l.items.find(y => y.t.toLowerCase() === x.t.toLowerCase()); if (old) old.done = false; else l.items.push(x); }
        added.push({ ...it, merged: l.id }); continue;
      }
    } else if (have.has(it.kind + '|' + it.title.toLowerCase())) continue;
    state.items.push(it); added.push(it);
  }
  return added;
}

// Keep what was actually said next to what it became, so nothing is lost in the sorting.
export function keepWords(added, said) {
  const text = String(said || '').trim().slice(0, NOTE_LEN), fresh = added.filter(i => !i.merged);
  if (!text || !fresh.length) return;
  const id = uid(); fresh.forEach(i => { i.src = id; });
  state.notes = [...usedNotes(state.notes, state.items).filter(n => n.id !== id), { id, day: today(), text }].slice(-NOTE_MAX);
}

// Deleting words means deleting them: from the daily backups too.
export function forgetWords(ids) {
  const drop = list => (list || []).filter(n => !ids.includes(n.id));
  state.notes = drop(state.notes); state.pendingSaid = '';
  try { localStorage.setItem(BACKUPS, JSON.stringify(readBackups().map(b => ({ ...b, state: { ...b.state, notes: drop(b.state.notes), pendingSaid: '' } })))); } catch {}
  save();
}

// ---------- actions ----------
export const find = id => state.items.find(i => i.id === id);
