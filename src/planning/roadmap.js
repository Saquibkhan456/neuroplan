// Spreads every goal's steps over the days ahead. No screen, no AI.
import { addDays, daysBetween, today } from '../core/dates.js';
import { byPriority, curStep, pieceMin, todoDone } from '../domain/rules.js';
import { countToday } from './today.js';
import { state } from '../storage/store.js';

// ---------- roadmap: every goal's pieces spread over the days ahead ----------
// Goals with a deadline come first and spread their pieces to finish a day early, more than one a day if needed,
// even past the daily 3: a real deadline always wins. Things said "for today" stay today.
// Other goals: one piece per goal per day, at most 3 pieces a day in all. Worked out fresh each time, so a missed day
// just moves the rest forward: progress never goes back, and nothing is ever "late" or "behind".
export const PER_DAY = 3;

let roadSig = '', roadMemo = null, freshFreeze = false; // freshFreeze: today's goals were just chosen, save them

export function roadmap() {
  const k0 = today(), ct = countToday(), more = ct.more, sig = k0 + more + !!ct.low + (ct.goals || []).join() + JSON.stringify(state.items);
  if (sig === roadSig) return roadMemo;
  const day = new Map(), finish = {}, used = {}; // day: "goalId:stepIndex" -> YYYY-MM-DD
  // Pieces already done today keep their slot, so finishing one never pulls in a new one (the day has a clear end).
  // "One more thing" opens one extra slot.
  used[k0] = doneToday() - (more ? 1 : 0);
  // Today's goals stay today's goals: the ones the day started with go first today, so a new capture
  // doesn't reshuffle the day. Then deadlines (soonest first), then the rest.
  const frozen = ct.goals || [];
  const goals = state.items.filter(t => t.kind === 'todo' && !todoDone(t) && !t.time).sort(byPriority) // timed reminders keep their own time
    .sort((a, b) => frozen.includes(b.id) - frozen.includes(a.id));
  // Low day: today holds one piece, the gentlest (no calls first, then shortest). What's due by tomorrow still comes first,
  // and a deadline that can't wait still wins. The rest moves along.
  if (ct.low) {
    const urgent = t => (t.due && t.due <= addDays(k0, 1)) || t.date === k0 ? 0 : 1;
    const heavy = t => { const s = curStep(t); return (/\b(call|ring|phone|meeting|talk to)\b/i.test(s.t) ? 1000 : 0) + pieceMin(s); };
    goals.sort((a, b) => urgent(a) - urgent(b) || heavy(a) - heavy(b));
  }
  const fits = x => (used[x] || 0) < (ct.low && x === k0 ? 1 : PER_DAY);
  const put = (t, i, x) => { used[x] = (used[x] || 0) + 1; day.set(`${t.id}:${i}`, x); };
  for (const t of goals) {
    let d = [k0, t.snooze, t.date].filter(Boolean).sort().pop(), last = null;
    const doneNow = t.steps.some(s => s.doneOn === k0);
    const left = t.steps.map((s, i) => ({ s, i })).filter(x => !x.s.done);
    if (t.due && t.due >= k0) { // a passed date paces normally; Today asks if it's still needed
      // Finish a day early when there's room; if the date is today or has passed, everything is for today.
      let target = daysBetween(d, t.due) >= 2 ? addDays(t.due, -1) : t.due; if (target < d) target = d;
      const span = daysBetween(d, target) + 1;
      // Pieces done today still count in the spread, so finishing one never pulls the next into today
      // (doing well must not mean more work). A tight date still gets its share: the total stays the same all day.
      const dn = d === k0 ? t.steps.filter(s => s.doneOn === k0).length : 0, all = left.length + dn;
      left.forEach(({ s, i }, j) => {
        let x = addDays(d, Math.floor((j + dn) * span / all));
        if (last && x < last) x = last;
        if (s.wait) { const w = s.until || addDays(last || addDays(d, -1), s.wait); if (w > x) x = w; }
        let y = x; while (y <= target && !fits(y)) y = addDays(y, 1);
        if (y > target) y = x; // no free slot before the deadline: the deadline wins over the daily 3
        put(t, i, y); last = y;
      });
    } else {
      if (d === k0 && doneNow) d = addDays(k0, 1); // today's piece is done: the next one is tomorrow
      left.forEach(({ s, i }, j) => {
        if (s.wait) { const w = s.until || addDays(last || addDays(d, -1), s.wait); if (w > d) d = w; }
        const forced = j === 0 && t.date && d === t.date && !doneNow; // said "for today" (or that day): it stays that day
        if (!forced) while (!fits(d)) d = addDays(d, 1);
        put(t, i, d); last = d; d = addDays(d, 1);
      });
    }
    finish[t.id] = last;
  }
  // Remember which goals today started with (see above).
  if (!ct.goals?.length) { freshFreeze = true; ct.goals = goals.filter(t => t.steps.some((s, i) => day.get(`${t.id}:${i}`) === k0)).map(t => t.id); }
  roadSig = sig; return roadMemo = { day, finish, goals };
}

export const stepDay = (t, s) => roadmap().day.get(`${t.id}:${t.steps.indexOf(s)}`);

// The pieces planned for day k, most important goal first.
export const piecesOn = k => { const r = roadmap(), out = []; for (const t of r.goals) t.steps.forEach((s, i) => { if (!s.done && r.day.get(`${t.id}:${i}`) === k) out.push({ t, s }); }); return out; };

export const doneToday = () => state.items.reduce((n, t) => n + (t.kind === 'todo' ? t.steps.filter(s => s.doneOn === today()).length : 0), 0);

export { roadSig, roadMemo, freshFreeze };
export const setFreshFreeze = v => { freshFreeze = v; };
