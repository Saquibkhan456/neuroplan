// Making items, and turning one kind into another.
import { isDay, isTime, today } from '../core/dates.js';
import { cap1, uid } from '../core/text.js';
import { WHERE } from './kinds.js';
import { todoExtras } from './schema.js';

// ---------- sorting: AI first, offline fallback ----------
// Offline guess of where something can be done (the AI does this better when it's on).
export function guessWhere(text) {
  const s = String(text || '').toLowerCase();
  if (/\b(call|ring|phone|text|whatsapp|voicemail|reply|message|msg)\b/.test(s)) return 'phone';
  if (/\b(email|e-mail|online|website|web|form|apply|pay|order|book|laptop|computer|download|upload|print)\b/.test(s)) return 'computer';
  if (/\b(buy|shop|shopping|pick up|collect|drop off|post office|pharmacy|chemist|supermarket|return|go to|visit|errand)\b/.test(s)) return 'out';
  if (/\b(clean|tidy|laundry|dishes|cook|garden|fix|sort out|wash|hoover|vacuum|find|look for|bins?|bedsheets)\b/.test(s)) return 'home';
  return 'any';
}

export function newItem(o) {
  const base = { id: uid(), kind: o.kind, title: cap1(String(o.title || '').trim()).slice(0, 120), created: today() };
  switch (o.kind) {
    case 'habit': return { ...base, tiny: o.tiny || '', anchor: o.anchor || '', days: o.days || [], log: {}, time: isTime(o.time) ? o.time : null, where: WHERE.includes(o.where) ? o.where : guessWhere(base.title) };
    case 'chore': return { ...base, every: o.every || 7, enough: o.enough || '', last: null };
    case 'todo': return { ...base, steps: (o.steps?.length ? o.steps : [base.title.split(/\s+/).length <= 6 // a short task is its own first step
      ? { t: base.title, min: /\b(reply|text|message|call|ring|email|send|check|pay|ask|tell)\b/i.test(base.title) ? 5 : 10 } : { t: `Start: ${base.title}`, min: 10 }])
      .map(s => ({ t: s.t, min: s.min || 10, wait: s.wait || 0, done: false, where: WHERE.includes(s.where) ? s.where : guessWhere(s.t + ' ' + base.title) })),
      due: o.due || null, skips: 0, snooze: null, why: String(o.why || '').trim().slice(0, 120), date: isDay(o.date) ? o.date : null, time: isDay(o.date) && isTime(o.time) ? o.time : null };
    case 'list': return { ...base, items: (o.items || []).map(t => ({ t: cap1(String(t).trim()).slice(0, 80), done: false })).filter(x => x.t) };
    case 'event': return { ...base, date: o.date || null, time: o.time || null, dur: o.dur || 60 };
    default: return { ...base, kind: 'park', note: o.note || '', worry: !!o.worry };
  }
}

// Converting an item to another kind keeps the title and fills sensible defaults.
export const convert = (it, kind) => ({ ...newItem({ kind, title: it.title, due: it.due, date: it.date, time: it.time, note: it.note }), ...(it.src ? { src: it.src } : {}) });

// Parking keeps everything (steps, what's ticked off, why, link, dates), so un-parking picks up where you left off.
export const parkItem = (t, note) => ({ ...convert(t, 'park'), ...(t.steps ? { steps: t.steps, due: t.due, ...todoExtras(t) } : {}), id: t.id, created: t.created, note });

export function unparkItem(p) {
  const fresh = convert(p, 'todo'), soon = k => k && k >= today() ? k : null; // dates that have passed are dropped: nothing comes back "late"
  const extras = todoExtras(p), date = soon(extras.date);
  return { ...fresh, ...extras, date, time: date ? extras.time : null, id: p.id, created: p.created,
    steps: p.steps?.length && !p.steps.every(s => s.done) ? p.steps : fresh.steps, due: soon(p.due) };
}
