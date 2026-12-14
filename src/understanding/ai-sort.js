// Prompt, answer shape and validation for AI sorting.
import { WDL, isDay, isTime, today } from '../core/dates.js';
import { newItem } from '../domain/factory.js';
import { ORDER, WHERE } from '../domain/kinds.js';
import { state } from '../storage/store.js';

export const nullable = t => ({ anyOf: [{ type: t }, { type: 'null' }] });

export const SORT_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['items'],
  properties: {
    items: {
      type: 'array', items: {
        type: 'object', additionalProperties: false,
        required: ['kind', 'title', 'tiny', 'anchor', 'days', 'every', 'enough', 'steps', 'due', 'date', 'time', 'worry', 'why', 'where', 'list_items'],
        properties: {
          kind: { type: 'string', enum: ORDER },
          title: { type: 'string' },
          tiny: { type: 'string' }, anchor: { type: 'string' },
          days: { type: 'array', items: { type: 'integer' } },
          every: { type: 'integer' }, enough: { type: 'string' },
          steps: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['t', 'min', 'wait_days', 'where'], properties: { t: { type: 'string' }, min: { type: 'integer' }, wait_days: { type: 'integer' }, where: { type: 'string', enum: WHERE } } } },
          why: { type: 'string' }, where: { type: 'string', enum: WHERE },
          due: nullable('string'), date: nullable('string'), time: nullable('string'),
          worry: { type: 'boolean' },
          list_items: { type: 'array', items: { type: 'string' } },
        },
      },
    },
  },
};

export function sortSystem() {
  const existing = state.items.filter(i => i.kind !== 'park').map(i => `- ${i.kind}: ${i.title}${i.kind === 'list' ? ` (has: ${i.items.filter(x => !x.done).map(x => x.t).join(', ').slice(0, 200)})` : ''}`).join('\n') || '(none)';
  return `You are the organiser inside NeuroPlan, an app for a person with ADHD. They ramble a brain dump; you sort it so they never have to.
Today is ${today()} (${WDL[new Date().getDay()]}).

Sort every distinct thing into exactly one kind:
- habit: something they want to do regularly to become a certain kind of person (exercise, reading, prayer, Quran, journaling).
Atomic Habits / Tiny Habits rules: "tiny" is a 2-minute version that still counts ("1 page", "put gym shoes on"). "anchor" ties it to something they already do ("after Fajr", "after work", "after brushing teeth"); use their words if they gave a time. "days": weekday numbers 0=Sun..6=Sat when they named days or a count per week (spread them out); [] means every day.
- chore: maintenance that repeats and is never "finished" (laundry, dishes, bins, cleaning, food shopping). "every": realistic days between doing it. "enough": the smallest version that counts as done ("1 load", "10 minutes"). Chores are morally neutral: never shame.
- todo: a one-off thing to get done. "steps": the next actions in order. The first step must be tiny and physical, under 5 minutes ("Find your old passport"). Each step starts with a verb and is one concrete, physical action. Each step is one day's piece of the project, so split anything longer than 25 minutes. 1 step for a simple task, up to 12 for a project. min = realistic minutes (max 25). Use wait_days > 0 (and min 0) for steps that are waiting on someone else, like "Wait for the post". "due": YYYY-MM-DD only if they gave a date or deadline, else null. If a deadline is a month ("runs out in March"), set due a couple of weeks before it.
"why": one short line, in their own words where possible, of why this todo matters to them ("so the March trip is safe"); "" if unclear. Never invent a reason.
Each step's "where": where it can be done: "phone" (a call or text), "computer" (email, forms, booking online), "out" (shops, post office, any errand), "home" (needs to be at home), or "any".
For a habit, "time" is HH:MM 24h only if they gave a clock time for it ("gym at 6pm"), else null; its "where" is where it happens ("out" for the gym, "any" for reading).
If they asked to be reminded at a day or time ("remind me to reply to Sam at 6"), put that in the todo's "date" (YYYY-MM-DD) and "time" (HH:MM 24h); otherwise both null. A reminder like that is a todo with one short step.
- event: something at a fixed date/time (appointments, meetings). "date" YYYY-MM-DD, "time" HH:MM 24h or null.
- list: things to buy or collect ("add milk and eggs to groceries", "we're out of bin bags"). "title" is the list's name: use an existing list name when it fits, "Groceries" for food and household shopping. "list_items" are the things, each short ("Milk"). Use one list item per list, not one per thing.
- park: ideas for someday, and worries or feelings that are not actions. Set worry=true for worries/feelings. If a worry hides a clear action (stressed about a presentation on Friday), create a todo for the action instead and do not also park it.

Rules: titles are short, in their own words. Do not invent facts (fees, phone numbers, official rules); if rules vary, add a step "Check the official website". Fill fields that don't apply to the kind with "", 0, [], null or false. Skip anything that is already in their list:
${existing}`;
}

// Never trust model output blindly: clamp numbers, check dates, drop empties.
export function cleanSorted(o) {
  const str = (s, n = 160) => String(s || '').trim().slice(0, n);
  const int = (n, lo, hi, d) => { n = Math.round(+n); return Number.isFinite(n) && n >= lo ? Math.min(hi, n) : d; };
  return (Array.isArray(o?.items) ? o.items : []).slice(0, 40).map(x => {
    const kind = ORDER.includes(x.kind) ? x.kind : 'todo';
    return newItem({
      kind, title: str(x.title, 120), tiny: str(x.tiny), anchor: str(x.anchor), enough: str(x.enough),
      days: Array.isArray(x.days) ? [...new Set(x.days.map(Number).filter(d => d >= 0 && d <= 6))].sort() : [],
      every: int(x.every, 1, 90, 7),
      steps: (Array.isArray(x.steps) ? x.steps : []).slice(0, 12).map(s => (+s.wait_days > 0)
        ? { t: str(s.t) || 'Wait', min: 0, wait: int(s.wait_days, 1, 365, 7), where: 'any' }
        : { t: str(s.t), min: Math.max(5, Math.round(int(s.min, 1, 60, 10) / 5) * 5), where: WHERE.includes(s.where) ? s.where : undefined }).filter(s => s.t),
      due: isDay(x.due) ? x.due : null, date: isDay(x.date) ? x.date : null, time: isTime(x.time) ? x.time : null,
      worry: !!x.worry, why: str(x.why, 120), where: WHERE.includes(x.where) ? x.where : undefined,
      items: Array.isArray(x.list_items) ? x.list_items.slice(0, 50).map(t => str(t, 80)).filter(Boolean) : [],
    });
  }).filter(i => i.title);
}
