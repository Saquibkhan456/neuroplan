// The shape of saved data. Everything read from storage, a backup or the AI passes through here.
import { cleanEvents, giveStepIds, isId } from './history.js';
import { isDay, isTime, today } from '../core/dates.js';
import { cap1, clampInt, clipStr, dayOrNull, uid } from '../core/text.js';
import { BLOCKS, ORDER, WHERE } from './kinds.js';

export const defaults = () => ({
  v: 2, items: [], events: [], notes: [], pendingSaid: '', draft: '', draftAt: 0, pending: null, pendingNote: '',
  today: { day: '', n: 0, more: false, rest: false }, // low = "low day": one small thing. rest = "Fresh start": today is done, no more nudges
  ai: { enabled: false, key: '', inTok: 0, outTok: 0 },
  // When the person is around. Only used to give steps a time for calendar reminders.
  day: { set: false, start: '07:00', end: '22:00', workStart: '09:00', workEnd: '17:30', workDays: [1, 2, 3, 4, 5], lunchStart: '12:30', lunchEnd: '13:00' },
  calDay: '', loopAdded: false, nudges: false, seen: '', back: '', // seen = last day the app was opened; back = day of a welcome back // nudges = Android app notifications are on // last day reminders were added; whether the daily "plan my day" reminder exists
});

export function cleanSteps(arr) {
  return (Array.isArray(arr) ? arr : []).slice(0, 30).filter(s => s && typeof s === 'object').map(s => {
    const wait = clampInt(s.wait, 0, 365, 0);
    const out = { t: clipStr(s.t) || (wait ? 'Wait' : ''), min: wait ? 0 : clampInt(s.min, 1, 120, 10), wait, done: !!s.done, where: WHERE.includes(s.where) ? s.where : 'any' };
    if (isId(s.id)) out.id = s.id;
    if (isDay(s.until)) out.until = s.until;
    if (isDay(s.doneOn)) out.doneOn = s.doneOn;
    if (+s.took > 0) out.took = clampInt(s.took, 1, 600, 1); // real minutes it took (to learn durations)
    if (BLOCKS.some(b => b[0] === s.block?.r) && isDay(s.block.on)) out.block = { r: s.block.r, on: s.block.on }; // last "what's in the way?" answer
    if (s.own) out.own = true; // the person corrected the time: it wins over any guess
    if (+s.spent > 0) out.spent = clampInt(s.spent, 1, 600, 1); // minutes put in before pausing
    if (clipStr(s.pickup, 120)) out.pickup = clipStr(s.pickup, 120); // "where did you stop?"  // the day it was ticked off (the roadmap starts the next piece the day after)
    return out;
  }).filter(s => s.t);
}

// What a to-do knows besides its steps and finish date. Parking must not lose any of it.
export function todoExtras(x) {
  const date = dayOrNull(x.date); // optional reminder: the day (and time) to bring it up
  return { why: clipStr(x.why, 120), date, time: date && isTime(x.time) ? x.time : null, ...(typeof x.hard === 'boolean' ? { hard: x.hard } : {}), // hard: the date can't move
    ...(typeof x.link === 'string' && /^https?:\/\/\S+$/.test(x.link) ? { link: x.link.slice(0, 500) } : {}) };
}

export function sanitizeItem(x) {
  if (!x || typeof x !== 'object' || !ORDER.includes(x.kind)) return null;
  const title = cap1(clipStr(x.title, 120)); if (!title) return null;
  const base = { id: typeof x.id === 'string' && /^[\w-]{1,40}$/.test(x.id) ? x.id : uid(), kind: x.kind, title, created: isDay(x.created) ? x.created : today(),
    ...(typeof x.src === 'string' && /^[\w-]{1,40}$/.test(x.src) ? { src: x.src } : {}) }; // src: the saved words it came from
  switch (x.kind) {
    case 'habit': {
      const log = {};
      if (x.log && typeof x.log === 'object') for (const k of Object.keys(x.log)) if (isDay(k) && x.log[k]) log[k] = 1;
      const days = Array.isArray(x.days) ? [...new Set(x.days.map(Number).filter(d => Number.isInteger(d) && d >= 0 && d <= 6))].sort() : [];
      return { ...base, tiny: clipStr(x.tiny), anchor: clipStr(x.anchor), days, log, time: isTime(x.time) ? x.time : null, where: WHERE.includes(x.where) ? x.where : 'any' };
    }
    case 'chore': return { ...base, every: clampInt(x.every, 1, 365, 7), enough: clipStr(x.enough), last: dayOrNull(x.last), prev: dayOrNull(x.prev) };
    case 'todo': {
      const steps = cleanSteps(x.steps);
      return { ...base, steps: steps.length ? steps : [{ t: `Start: ${title}`, min: 10, wait: 0, done: false, where: 'any' }], due: dayOrNull(x.due), skips: clampInt(x.skips, 0, 99, 0), snooze: dayOrNull(x.snooze),
        ...todoExtras(x), ...(+x.later > Date.now() ? { later: +x.later } : {}) }; // later: "wrong time", back in a few hours
    }
    case 'list': return { ...base, items: (Array.isArray(x.items) ? x.items : []).slice(0, 300).filter(o => o && typeof o === 'object').map(o => ({ t: cap1(clipStr(o.t, 80)), done: !!o.done })).filter(o => o.t) };
    case 'event': return { ...base, date: dayOrNull(x.date), time: isTime(x.time) ? x.time : null, dur: clampInt(x.dur, 5, 1440, 60) };
    default: {
      const steps = cleanSteps(x.steps); // a parked to-do keeps its steps, so un-parking loses nothing
      return { ...base, note: clipStr(x.note), worry: !!x.worry, ...(steps.length ? { steps, due: dayOrNull(x.due), ...todoExtras(x) } : {}) };
    }
  }
}

// Words are kept only while something that came from them still exists.
const NOTE_LEN = 4000, NOTE_MAX = 100;

export const usedNotes = (notes, items) => notes.filter(n => items.some(i => i.src === n.id)).slice(-NOTE_MAX);

export function sanitizeState(s) {
  const d = defaults(), list = a => (Array.isArray(a) ? a : []).map(sanitizeItem).filter(Boolean);
  const ai = s.ai && typeof s.ai === 'object' ? s.ai : {}, t = s.today && typeof s.today === 'object' ? s.today : {};
  const num = n => Number.isFinite(+n) && +n > 0 ? +n : 0;
  const items = list(s.items);
  giveStepIds(items);
  return {
    ...d,
    items,
    events: cleanEvents(s.events),
    notes: usedNotes((Array.isArray(s.notes) ? s.notes : []).filter(n => n && typeof n.id === 'string' && /^[\w-]{1,40}$/.test(n.id))
      .map(n => ({ id: n.id, day: isDay(n.day) ? n.day : today(), text: clipStr(n.text, NOTE_LEN) })).filter(n => n.text), items),
    pendingSaid: clipStr(s.pendingSaid, NOTE_LEN),
    extra: [...(Array.isArray(s.extra) ? s.extra : []), ...(Array.isArray(s.items) ? s.items : []).filter(x => x && typeof x === 'object' && typeof x.kind === 'string' && !ORDER.includes(x.kind))].slice(0, 500),
    pending: Array.isArray(s.pending) ? list(s.pending) : null,
    pendingNote: clipStr(s.pendingNote, 60),
    draft: clipStr(s.draft, 20000), draftAt: num(s.draftAt),
    today: { day: isDay(t.day) ? t.day : '', n: clampInt(t.n, 0, 999, 0), more: !!t.more, rest: !!t.rest, low: !!t.low, moved: Array.isArray(t.moved) ? t.moved.filter(x => typeof x === 'string').slice(0, 200) : [], ...(Array.isArray(t.goals) ? { goals: t.goals.filter(x => typeof x === 'string').slice(0, 50) } : {}) },
    ai: { enabled: !!ai.enabled, key: typeof ai.key === 'string' && /^sk-ant-[\w-]+$/.test(ai.key) ? ai.key : '', inTok: num(ai.inTok), outTok: num(ai.outTok), cost: num(ai.cost) },
    day: (() => {
      const y = s.day && typeof s.day === 'object' ? s.day : {}, dd = d.day, t = (v, f) => isTime(v) ? v : f;
      const out = { set: !!y.set, start: t(y.start, dd.start), end: t(y.end, dd.end), workStart: t(y.workStart, dd.workStart), workEnd: t(y.workEnd, dd.workEnd),
        lunchStart: 'lunchStart' in y ? (isTime(y.lunchStart) ? y.lunchStart : '') : dd.lunchStart, lunchEnd: isTime(y.lunchEnd) ? y.lunchEnd : dd.lunchEnd,
        workDays: Array.isArray(y.workDays) ? [...new Set(y.workDays.map(Number).filter(n => Number.isInteger(n) && n >= 0 && n <= 6))].sort() : dd.workDays };
      if (out.end <= out.start) { out.start = dd.start; out.end = dd.end; }
      if (out.workEnd <= out.workStart) { out.workStart = dd.workStart; out.workEnd = dd.workEnd; }
      return out;
    })(),
    calDay: isDay(s.calDay) ? s.calDay : '', loopAdded: !!s.loopAdded, nudges: !!s.nudges, seen: isDay(s.seen) ? s.seen : '', back: isDay(s.back) ? s.back : '',
  };
}

export { NOTE_LEN, NOTE_MAX };
