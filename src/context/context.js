// One picture of the person's day right now. Pure: give it the data and the time.
// Every fact says where it came from: "confirmed" (they told us) or "assumed" (our default).
import { dayKey } from '../core/dates.js';

const LEEWAY = 10; // minutes kept clear before an appointment, to get ready

const mins = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };

export function getContext(data, now = new Date()) {
  const day = dayKey(now), at = now.getHours() * 60 + now.getMinutes(), D = data.day;
  const commitments = data.items.filter(e => e.kind === 'event' && e.date === day && e.time)
    .map(e => ({ id: e.id, title: e.title, time: e.time, start: mins(e.time), end: mins(e.time) + (e.dur || 60), source: 'confirmed' }))
    .sort((a, b) => a.start - b.start);
  const current = commitments.find(c => c.start <= at && at < c.end) || null;
  const next = commitments.find(c => c.start > at) || null;
  const minutesToNext = next ? next.start - at : null;
  const t = data.today.day === day ? data.today : {};
  return {
    day, at, commitments, current, next, minutesToNext,
    room: next ? Math.max(0, minutesToNext - LEEWAY) : null, // minutes usable before the next thing; null = no limit known
    lowDay: !!t.low, resting: !!t.rest,
    facts: [{ type: 'workHours', value: { days: D.workDays, from: D.workStart, to: D.workEnd }, source: D.set ? 'confirmed' : 'assumed' }],
  };
}
