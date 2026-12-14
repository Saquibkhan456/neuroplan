// What to offer when something is in the way. Plain rules, reordered by what has worked before.
import { TALKY } from '../domain/kinds.js';
import { helped } from '../learning/helped.js';

const PROVEN = 2; // one lucky time is not a pattern

// way: the name it is remembered by. act: the tap that does it. No way = only putting it off.
const WAYS = {
  findout: { act: 'findout', label: () => 'Add a 5-minute “find out how” step' },
  smaller: { act: 'smaller', label: () => 'Break it into smaller steps' },
  tiny: { act: 'tiny', label: () => 'Something tiny instead' },
  later3: { act: 'laterh', h: 3, defer: true, label: () => 'This one in 3 hours' },
  clock: { act: 'spark', k: 'clock', label: () => 'Beat the clock: 5 min' },
  music: { act: 'spark', k: 'music', label: () => 'Music on, then start' },
  place: { act: 'spark', k: 'place', label: () => 'Do it somewhere else' },
  look: { act: 'spark', k: 'look', label: () => 'Just look at it (2 min)' },
  prep: { act: 'prep', label: s => TALKY.test(s.t) ? 'Write what you’ll say first' : 'Add a tiny get-ready step' },
};

const HELP = {
  how: { title: 'Let’s find out first', note: 'Not knowing how is a step of its own.', ways: ['findout', 'smaller'] },
  energy: { title: 'Low energy is fine', ways: ['tiny', 'later3'] },
  boring: { title: 'Let’s make it less dull', ways: ['clock', 'music', 'place'], hint: 'Last time it felt dull.' },
  dread: { title: 'That’s a heavy one. Let’s make it lighter.', ways: ['look', 'prep'], hint: 'Last time it felt heavy.' },
};

const option = (id, step, wins) => {
  const { label, defer, ...w } = WAYS[id];
  return { ...w, ...(defer ? {} : { way: id }), label: label(step), helped: !defer && (wins[id] || 0) >= PROVEN };
};

// The usual order, except that help which has proved itself moves to the front.
const ranked = (ids, wins) => { const score = id => (wins[id] || 0) >= PROVEN ? wins[id] : 0; return [...ids].sort((a, b) => score(b) - score(a)); };

// null for answers that are not about getting unstuck ("Too big", "Wrong time", "Not needed").
export function helpFor(reason, step, events) {
  const h = HELP[reason]; if (!h) return null;
  const wins = helped(events);
  return { title: h.title, note: h.note || '', options: ranked(h.ways, wins).map(id => option(id, step, wins)) };
}

// One quiet line on the Today card, when the last answer was recent.
export function hintFor(reason, step, events) {
  const h = HELP[reason]; if (!h?.hint) return null;
  const wins = helped(events);
  return { text: h.hint, ...option(ranked(h.ways, wins)[0], step, wins) };
}
