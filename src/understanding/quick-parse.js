// One short sentence straight to an item, without AI.
import { cap1, plainQuotes } from '../core/text.js';
import { guessWhere } from '../domain/factory.js';
import { state } from '../storage/store.js';
import { parseWhen } from './when.js';

// ---------- the fast lane: one short thing, saved straight away ----------
// "add milk and eggs to groceries", "remind me to reply to Sam at 6", "remind me to call the bank tomorrow".
// Returns item specs, or null if it isn't one of these (then the normal sorting runs).
export const LIST_ALIAS = { groceries: 'Groceries', grocery: 'Groceries', shopping: 'Groceries', 'food shopping': 'Groceries', food: 'Groceries', supermarket: 'Groceries', shop: 'Groceries' };

export function listTitle(raw) {
  const n = raw.toLowerCase().replace(/\b(my|the|our|a|list)\b/g, ' ').replace(/\s+/g, ' ').trim();
  const have = state.items.find(i => i.kind === 'list' && i.title.toLowerCase() === n);
  return have ? have.title : LIST_ALIAS[n] || (n ? cap1(n) : 'Groceries');
}

export const splitList = s => s.split(/\s*(?:,|\band\b|\bplus\b|&)\s*/i).map(x => x.replace(/^(some|a|an|more)\s+/i, '').replace(/[.!]+$/, '').trim()).filter(Boolean);

export function quickParse(text) {
  const t = plainQuotes(text).trim().replace(/[.!]+$/, '');
  if (!t || t.split(/\s+/).length > 25 || (t.match(/\b(remind me|add\b|put\b)/gi) || []).length > 1) return null;
  // Lists: "add milk and eggs to groceries", "put bin bags on the shopping list", "grocery list: milk, eggs", "we're out of milk"
  let m = t.match(/^(?:please\s+|can you\s+)?(?:add|put|stick|pop)\s+(.+?)\s+(?:to|on|onto|in)\s+(?:my\s+|the\s+|our\s+)?(.{2,30}?)(\s+list)?$/i);
  if (m) {
    const name = m[2].toLowerCase().replace(/\s+list$/, '');
    const known = m[3] || LIST_ALIAS[name] || state.items.some(i => i.kind === 'list' && i.title.toLowerCase() === name);
    if (known && name.split(/\s+/).length <= 3) return [{ kind: 'list', title: listTitle(name), items: splitList(m[1]) }];
  }
  m = t.match(/^(?:my\s+|the\s+)?(.{2,30}?)\s+list\s*[:,-]\s*(.+)$/i);
  if (m) return [{ kind: 'list', title: listTitle(m[1]), items: splitList(m[2]) }];
  m = t.match(/^(?:we(?:'re| are)\s+out of|we(?:'re| are)\s+running low on|out of|we need(?: more)?)\s+(.+)$/i);
  if (m && splitList(m[1]).every(x => x.split(/\s+/).length <= 3)) return [{ kind: 'list', title: listTitle('groceries'), items: splitList(m[1]) }];
  m = t.match(/^(?:please\s+)?(?:add|put)\s+(.+?)\s+(?:to|in|into)\s+(?:my\s+|the\s+)?(?:routines?|habits?)$/i);
  if (m) return [{ kind: 'habit', title: cap1(m[1].replace(/^(a|an|some)\s+/i, '')), tiny: 'just 2 minutes' }];
  // Reminders: "remind me to reply to Sam at 6", "remind me about the parcel tomorrow"
  m = t.match(/^(?:hey\s+|please\s+|ok(?:ay)?\s+)?(?:remind me|set a reminder|reminder|don'?t let me forget)\s*(?:to\s+|that\s+|about\s+|i need to\s+)?(.+)$/i);
  if (m) {
    const w = parseWhen(m[1]);
    const title = cap1(w.rest.replace(/^(to|that|about)\s+/i, '').replace(/^i (need|have) to\s+/i, '')) || 'Reminder';
    const where = guessWhere(title), quick = /\b(reply|text|message|msg|call|ring|email|send|check|pay|book|ask|tell)\b/i.test(title);
    return [{ kind: 'todo', title, date: w.date, time: w.time, steps: [{ t: title, min: quick ? 5 : 10, where }] }];
  }
  return null;
}
