// NeuroPlan v1.15: say what's on your mind, the app sorts it, you see one thing at a time.
// All data stays in this browser (localStorage). The AI is off unless you turn it on and add your own key.
(() => {
  'use strict';

  // ---------- storage ----------
  const KEY = 'neuroplan.v2';
  const defaults = () => ({
    v: 2, items: [], draft: '', draftAt: 0, pending: null, pendingNote: '',
    today: { day: '', n: 0, more: false, rest: false }, // rest = "Fresh start": today is done, no more nudges
    ai: { enabled: false, key: '', inTok: 0, outTok: 0 },
    // When the person is around. Only used to give steps a time for calendar reminders.
    day: { set: false, start: '07:00', end: '22:00', workStart: '09:00', workEnd: '17:30', workDays: [1, 2, 3, 4, 5], lunchStart: '12:30', lunchEnd: '13:00' },
    calDay: '', loopAdded: false, nudges: false, seen: '', back: '', // seen = last day the app was opened; back = day of a welcome back // nudges = Android app notifications are on // last day reminders were added; whether the daily "plan my day" reminder exists
  });
  // Safety net: never start empty over data we couldn't read. Keep a rescue copy and use the newest automatic backup.
  const BACKUPS = 'neuroplan.backups', RESCUE = 'neuroplan.rescue';
  const readBackups = () => { try { const b = JSON.parse(localStorage.getItem(BACKUPS)); return Array.isArray(b) ? b.filter(x => x && x.state && Array.isArray(x.state.items)) : []; } catch { return []; } };
  let loadProblem = ''; // '' | 'restored' | 'kept' (shown once, calmly, after start)
  let state = (() => {
    const raw = localStorage.getItem(KEY);
    if (raw == null) return defaults();
    try { const s = JSON.parse(raw); if (s && s.v === 2 && Array.isArray(s.items)) return { ...defaults(), ...s, ai: { ...defaults().ai, ...(s.ai || {}) } }; } catch {}
    try { localStorage.setItem(`${RESCUE}.${Date.now()}`, raw); } catch {} // unreadable, or from a newer version: keep it untouched
    const b = readBackups()[0];
    if (b) { loadProblem = 'restored'; return { ...defaults(), ...b.state }; }
    loadProblem = 'kept'; return defaults();
  })();
  // One automatic backup a day (the state as the day began), last 7 days, never with the AI key.
  function autoBackup() {
    const k = today(), list = readBackups();
    if (list[0]?.day === k || !state.items.length) return; // nothing to keep, or already kept today
    const snap = { ...state, ai: { ...state.ai, key: '' }, draft: '', pending: null };
    list.unshift({ day: k, n: state.items.length, state: snap });
    for (let keep = 7; keep > 0; keep--) { try { localStorage.setItem(BACKUPS, JSON.stringify(list.slice(0, keep))); return; } catch {} } // phone storage full: keep fewer
  }
  const save = () => { autoBackup(); localStorage.setItem(KEY, JSON.stringify(state)); window.NPNative?.changed(); }; // the Android app re-plans its nudges
  const NATIVE = !!window.NPNative;
  const VERSION = '1.15', VER_KEY = 'neuroplan.ver';
  const WHATS_NEW = 'Today is calmer: one card, clear dots for each piece, and finishing early never pulls in more.'; // running as the Android app (see native.js)
  // Safety: wipe the API key left behind by the old version (v0.5), so the key lives in one place only.
  try { const old = JSON.parse(localStorage.getItem('neuroplan.v1')); if (old?.ai?.key) { old.ai.key = ''; old.ai.enabled = false; localStorage.setItem('neuroplan.v1', JSON.stringify(old)); } } catch {}

  // ---------- small helpers ----------
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
  const pad = n => String(n).padStart(2, '0');
  const dayKey = d => { d = new Date(d); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const parseDay = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
  const today = () => dayKey(Date.now());
  const addDays = (k, n) => { const d = parseDay(k); d.setDate(d.getDate() + n); return dayKey(d); };
  const daysBetween = (a, b) => Math.round((parseDay(b) - parseDay(a)) / 864e5);
  const isDay = k => typeof k === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(k) && !isNaN(parseDay(k));
  const isTime = t => typeof t === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
  const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const WDL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const niceDay = k => {
    const n = daysBetween(today(), k);
    if (n === 0) return 'today'; if (n === 1) return 'tomorrow'; if (n === -1) return 'yesterday';
    if (n > 1 && n < 7) return WD[parseDay(k).getDay()];
    return parseDay(k).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  };
  const niceTime = t => { if (!t) return ''; let [h, m] = t.split(':').map(Number); const ap = h >= 12 ? 'pm' : 'am'; h = h % 12 || 12; return m ? `${h}:${pad(m)} ${ap}` : `${h} ${ap}`; };
  const cap1 = s => s ? s[0].toUpperCase() + s.slice(1) : s;
  const KINDS = {
    habit: { label: 'Habits', hint: 'every day or week', one: 'Habit' },
    chore: { label: 'Chores', hint: 'keep things running', one: 'Chore' },
    todo: { label: 'To-dos & projects', hint: '', one: 'To-do' },
    event: { label: 'Appointments', hint: '', one: 'Appointment' },
    list: { label: 'Lists', hint: 'things to get', one: 'List' },
    park: { label: 'Parked, not for now', hint: '', one: 'Parked' },
  };
  const ORDER = ['habit', 'chore', 'todo', 'event', 'list', 'park'];

  // ---------- item logic ----------
  const habitDue = (h, k) => !h.days?.length || h.days.includes(parseDay(k).getDay());
  const habitMissedYesterday = h => {
    const y = addDays(today(), -1);
    return h.created < today() && habitDue(h, y) && !h.log?.[y] && !h.log?.[today()];
  };
  const choreAge = c => c.last ? daysBetween(c.last, today()) : c.every; // never done: treat as due
  const choreDue = c => choreAge(c) >= c.every;
  const choreFresh = c => Math.max(0, Math.min(1, 1 - choreAge(c) / c.every));
  const realSteps = t => t.steps.filter(s => !s.wait);
  const todoDone = t => t.steps.every(s => s.done);
  const curStep = t => t.steps.find(s => !s.done);

  // ---------- data checks ----------
  // Everything loaded (from this phone or a backup file) is rebuilt field by field,
  // so a broken or tampered file can never crash the app or inject HTML.
  const clipStr = (s, n = 160) => (typeof s === 'string' ? s : typeof s === 'number' ? String(s) : '').trim().slice(0, n);
  const clampInt = (n, lo, hi, d) => { n = Math.round(+n); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d; };
  const dayOrNull = k => isDay(k) ? k : null;
  // Where something can be done. Used to pick things that fit where you are right now.
  const WHERE = ['any', 'home', 'out', 'phone', 'computer'];
  const PLACE_OK = { work: ['phone', 'computer', 'any'], home: ['home', 'phone', 'computer', 'any'], out: ['out', 'phone', 'any'] };
  function cleanSteps(arr) {
    return (Array.isArray(arr) ? arr : []).slice(0, 30).filter(s => s && typeof s === 'object').map(s => {
      const wait = clampInt(s.wait, 0, 365, 0);
      const out = { t: clipStr(s.t) || (wait ? 'Wait' : ''), min: wait ? 0 : clampInt(s.min, 1, 120, 10), wait, done: !!s.done, where: WHERE.includes(s.where) ? s.where : 'any' };
      if (isDay(s.until)) out.until = s.until;
      if (isDay(s.doneOn)) out.doneOn = s.doneOn;
      if (+s.took > 0) out.took = clampInt(s.took, 1, 600, 1); // real minutes it took (to learn durations)
      if (+s.spent > 0) out.spent = clampInt(s.spent, 1, 600, 1); // minutes put in before pausing
      if (clipStr(s.pickup, 120)) out.pickup = clipStr(s.pickup, 120); // "where did you stop?"  // the day it was ticked off (the roadmap starts the next piece the day after)
      return out;
    }).filter(s => s.t);
  }
  function sanitizeItem(x) {
    if (!x || typeof x !== 'object' || !ORDER.includes(x.kind)) return null;
    const title = cap1(clipStr(x.title, 120)); if (!title) return null;
    const base = { id: typeof x.id === 'string' && /^[\w-]{1,40}$/.test(x.id) ? x.id : uid(), kind: x.kind, title, created: isDay(x.created) ? x.created : today() };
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
        const date = dayOrNull(x.date); // optional reminder: the day (and time) to bring it up
        return { ...base, steps: steps.length ? steps : [{ t: `Start: ${title}`, min: 10, wait: 0, done: false, where: 'any' }], due: dayOrNull(x.due), skips: clampInt(x.skips, 0, 99, 0), snooze: dayOrNull(x.snooze), why: clipStr(x.why, 120),
          date, time: date && isTime(x.time) ? x.time : null, ...(+x.later > Date.now() ? { later: +x.later } : {}), ...(typeof x.hard === 'boolean' ? { hard: x.hard } : {}), ...(typeof x.link === 'string' && /^https?:\/\/\S+$/.test(x.link) ? { link: x.link.slice(0, 500) } : {}) }; // later: "wrong time", back in a few hours; hard: the date can't move
      }
      case 'list': return { ...base, items: (Array.isArray(x.items) ? x.items : []).slice(0, 300).filter(o => o && typeof o === 'object').map(o => ({ t: cap1(clipStr(o.t, 80)), done: !!o.done })).filter(o => o.t) };
      case 'event': return { ...base, date: dayOrNull(x.date), time: isTime(x.time) ? x.time : null, dur: clampInt(x.dur, 5, 1440, 60) };
      default: {
        const steps = cleanSteps(x.steps); // a parked to-do keeps its steps, so un-parking loses nothing
        return { ...base, note: clipStr(x.note), worry: !!x.worry, ...(steps.length ? { steps, due: dayOrNull(x.due) } : {}) };
      }
    }
  }
  function sanitizeState(s) {
    const d = defaults(), list = a => (Array.isArray(a) ? a : []).map(sanitizeItem).filter(Boolean);
    const ai = s.ai && typeof s.ai === 'object' ? s.ai : {}, t = s.today && typeof s.today === 'object' ? s.today : {};
    const num = n => Number.isFinite(+n) && +n > 0 ? +n : 0;
    return {
      ...d,
      items: list(s.items),
      extra: [...(Array.isArray(s.extra) ? s.extra : []), ...(Array.isArray(s.items) ? s.items : []).filter(x => x && typeof x === 'object' && typeof x.kind === 'string' && !ORDER.includes(x.kind))].slice(0, 500),
      pending: Array.isArray(s.pending) ? list(s.pending) : null,
      pendingNote: clipStr(s.pendingNote, 60),
      draft: clipStr(s.draft, 20000), draftAt: num(s.draftAt),
      today: { day: isDay(t.day) ? t.day : '', n: clampInt(t.n, 0, 999, 0), more: !!t.more, rest: !!t.rest, moved: Array.isArray(t.moved) ? t.moved.filter(x => typeof x === 'string').slice(0, 200) : [], ...(Array.isArray(t.goals) ? { goals: t.goals.filter(x => typeof x === 'string').slice(0, 50) } : {}) },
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
  state = sanitizeState(state); save();

  // Prepare wait steps: a wait starts counting when the step before it is finished.
  function tickWaits() {
    let changed = false;
    for (const t of state.items) {
      if (t.kind !== 'todo') continue;
      const s = curStep(t);
      if (s && s.wait && !s.until) { s.until = addDays(today(), s.wait); changed = true; }
    }
    if (changed) save();
  }

  // To-dos you could work on that day, most important first (deadline, then least put-off, then oldest).
  function activeTodos(k) {
    const c = state.items.filter(t => t.kind === 'todo' && !todoDone(t) && !(t.snooze && t.snooze > k) && !(t.date && t.date > k))
      .filter(t => { const s = curStep(t); return !(s.wait && s.until > k); });
    return c.sort(byPriority);
  }
  function byPriority(a, b) {
    return (a.due || '9999') < (b.due || '9999') ? -1 : (a.due || '9999') > (b.due || '9999') ? 1
      : (a.skips || 0) - (b.skips || 0) || (a.created < b.created ? -1 : 1);
  }

  // ---------- roadmap: every goal's pieces spread over the days ahead ----------
  // Goals with a deadline come first and spread their pieces to finish a day early, more than one a day if needed,
  // even past the daily 3: a real deadline always wins. Things said "for today" stay today.
  // Other goals: one piece per goal per day, at most 3 pieces a day in all. Worked out fresh each time, so a missed day
  // just moves the rest forward: progress never goes back, and nothing is ever "late" or "behind".
  const PER_DAY = 3;
  const pieceMin = s => s.wait ? 5 : s.min;
  // Each piece is an equal share of the goal, so even the 2-minute first piece is a real jump.
  // Time put in before a pause moves a piece a little too (never all the way).
  const pct = (t, plus) => Math.min(100, Math.round(100 * t.steps.reduce((n, s) => n + (s.done || s === plus ? 1 : Math.min(0.8, (s.spent || 0) / (pieceMin(s) || 1))), 0) / (t.steps.length || 1)));
  let roadSig = '', roadMemo = null, freshFreeze = false; // freshFreeze: today's goals were just chosen, save them
  function roadmap() {
    const k0 = today(), ct = countToday(), more = ct.more, sig = k0 + more + (ct.goals || []).join() + JSON.stringify(state.items);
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
    const fits = x => (used[x] || 0) < PER_DAY;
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
  const stepDay = (t, s) => roadmap().day.get(`${t.id}:${t.steps.indexOf(s)}`);
  // The pieces planned for day k, most important goal first.
  const piecesOn = k => { const r = roadmap(), out = []; for (const t of r.goals) t.steps.forEach((s, i) => { if (!s.done && r.day.get(`${t.id}:${i}`) === k) out.push({ t, s }); }); return out; };
  const doneToday = () => state.items.reduce((n, t) => n + (t.kind === 'todo' ? t.steps.filter(s => s.doneOn === today()).length : 0), 0);
  // "On track for Fri". If a real deadline is tight, say so kindly and honestly. Never quietly move it.
  // Hard dates (set by someone else: tax, bills, forms, renewals) never get a later date offered. Soft ones can breathe.
  const HARD_RE = /\b(tax|bill|pay|rent|fine|fee|renew|passport|visa|licen[cs]e|form|application|apply|submit|deadline|exam|interview|flight|council|bank|insurance|court|deposit|invoice|return)\b/i;
  const isHard = t => typeof t.hard === 'boolean' ? t.hard : HARD_RE.test(`${t.title} ${t.why || ''}`);
  // "On track for Fri", or honest and early: "Tight: 2 pieces a day until Wed". Never quietly move a date.
  function track(t) {
    const r = roadmap(), f = r.finish[t.id], k0 = today(); if (!f) return null;
    if (!t.due) return f === k0 ? null : { txt: `Done by ${niceDay(f)}` }; // "done by today" reads like pressure: say nothing
    const left = t.steps.filter(s => !s.done).length, calm = [addDays(k0, left), addDays(t.due, 1)].sort().pop(); // one piece a day, still finishing a day early
    if (t.due < k0) return isHard(t) ? { txt: `Its date (${niceDay(t.due)}) has passed. If it still matters, a quick call or email often sorts it.` }
      : { txt: `Its date (${niceDay(t.due)}) has passed. Still needed?`, fix: [f, addDays(k0, 1)].sort().pop(), fixTxt: 'Pick a new date' };
    const per = {}; t.steps.forEach((s, i) => { const d = !s.done && r.day.get(`${t.id}:${i}`); if (d) per[d] = (per[d] || 0) + 1; });
    const most = Math.max(0, ...Object.values(per));
    if (f <= t.due && most < 2) return { txt: `On track for ${niceDay(t.due)}` };
    const txt = f <= t.due ? `Tight: ${most} pieces a day until ${niceDay(t.due)}` : `Tight for ${niceDay(t.due)}: ${left} piece${left === 1 ? '' : 's'} left. A little extra today helps.`;
    return isHard(t) ? { txt } : { txt, fix: calm, fixTxt: `Give it until ${niceDay(calm)}` };
  }
  const trackHtml = t => { const r = track(t); return r ? `<p class="m small track">${esc(r.txt)}${r.fix ? ` <button class="link inline" data-a="setdue" data-id="${t.id}" data-d="${r.fix}">${r.fixTxt || 'Use this date'}</button>` : ''}</p>` : ''; };
  // The one thing to show on Today.
  // (A reminder set for later today waits in the list until about half an hour before.)
  const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
  const nowPick = () => { const k = today(), m = nowMin(); if (resting(k)) return null; return activeTodos(k).find(t => t.date === k && t.time && toMin(t.time) <= m + 30) || piecesOn(k).find(p => !(p.t.later > Date.now()))?.t || null; };
  function countToday() { if (state.today.day !== today()) state.today = { day: today(), n: 0, more: false, rest: false }; return state.today; }
  const resting = k => k === today() && countToday().rest;

  // ---------- planner: give today's things a time (plain code, no AI) ----------
  // Free time = day start to day end, minus work, appointments and habits with a fixed time.
  // Then up to 3 to-do steps, habits due today and up to 2 chores go into the first gap that suits them:
  //  - lunch on work days takes one quick phone/computer step (a "quick win" slot)
  //  - calls only 9:00–17:00, at most one a day (offices are open)
  //  - errands only 8:30–20:00 (shops are open)
  //  - after 20:00 only short, easy things (15 min or less)
  //  - at most 3 hours of to-do work, 10 minutes between things, the rest of the day stays empty on purpose
  const toMin = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
  // Night owls: a day that ends at 1:30 am ends at minute 1530, after midnight. Times before the day starts count as the night before.
  const dayEndMin = () => { const e = toMin(state.day.end); return e <= toMin(state.day.start) ? e + 1440 : e; };
  const dayNowMin = () => { const m = nowMin(); return m < toMin(state.day.start) && dayEndMin() > 1440 ? m + 1440 : m; };
  const toHM = n => `${pad(Math.floor(n / 60))}:${pad(n % 60)}`;
  const BUFFER = 10, MAX_STEPS = 3, MAX_CHORES = 2, MAX_TODO_MIN = 180, EVENING = 20 * 60;
  const WINDOW = { phone: [9 * 60, 17 * 60], out: [8 * 60 + 30, 20 * 60] };
  function planDay(k, skip) { // skip: to-do ids assumed done by then (for "when will this come back?")
    const D = state.day, isToday = k === today(), now = new Date();
    const from = isToday ? Math.ceil((now.getHours() * 60 + now.getMinutes() + 5) / 5) * 5 : toMin(D.start) + 15; // other days: after the morning nudge
    const dayEnd = Math.min(1440, dayEndMin()), busy = [], plan = [];
    if (resting(k)) return { plan, left: [] }; // "Fresh start": nothing more today
    const workDay = D.workDays.includes(parseDay(k).getDay());
    if (workDay) busy.push([toMin(D.workStart), toMin(D.workEnd)]);
    for (const e of state.items) if (e.kind === 'event' && e.date === k && e.time) busy.push([toMin(e.time), toMin(e.time) + (e.dur || 60)]);
    const habits = state.items.filter(h => h.kind === 'habit' && habitDue(h, k) && !h.log?.[k]);
    for (const h of habits) if (h.time) {
      busy.push([toMin(h.time), toMin(h.time) + 15]);
      if (toMin(h.time) >= from) plan.push({ at: toMin(h.time), min: 15, title: h.title, note: h.tiny ? `Tiny version: ${h.tiny}` : '', id: h.id, kind: 'habit', fixed: true });
    }
    // To-dos with a reminder time ("remind me at 6") keep that exact time.
    const nowM = isToday ? now.getHours() * 60 + now.getMinutes() : -1;
    for (const t of activeTodos(k).filter(t => t.date === k && t.time)) {
      const s = curStep(t), a = toMin(t.time), mn = s.wait ? 5 : s.min;
      busy.push([a, a + mn]);
      if (a > nowM) plan.push({ at: a, min: mn, title: s.wait ? `Check: ${s.t}` : s.t, note: realSteps(t).length > 1 ? t.title : '', id: t.id, kind: 'todo', why: t.why, where: s.where || 'any', fixed: true });
    }
    // Free gaps.
    busy.sort((a, b) => a[0] - b[0]);
    const gaps = []; let cur = Math.max(toMin(D.start), from);
    for (const [s, e] of busy) { if (s > cur) gaps.push({ a: cur, b: Math.min(s, dayEnd) }); cur = Math.max(cur, e + BUFFER); }
    if (cur < dayEnd) gaps.push({ a: cur, b: dayEnd });
    if (workDay && D.lunchStart && toMin(D.lunchStart) >= from && D.lunchStart >= D.workStart && D.lunchEnd <= D.workEnd)
      gaps.push({ a: toMin(D.lunchStart), b: toMin(D.lunchEnd), lunch: true });
    // What needs a time, most important first.
    const queue = []; let todoMin = 0;
    for (const { t, s } of piecesOn(k)) { // the roadmap already decided which pieces belong to this day
      const q = s.wait ? { min: 5, title: `Check: ${s.t}`, note: `Has it finished? (${t.title})`, where: 'any' }
        : { min: s.min, title: s.t, note: realSteps(t).length > 1 ? t.title : '', where: s.where || 'any' };
      if (todoMin + q.min > MAX_TODO_MIN) continue;
      todoMin += q.min; queue.push({ ...q, id: t.id, kind: 'todo', why: t.why });
    }
    for (const h of habits) if (!h.time) queue.push({ min: 10, title: h.title, note: h.tiny ? `Tiny version: ${h.tiny}` : '', id: h.id, kind: 'habit', where: h.where || 'any' });
    for (const c of state.items.filter(c => c.kind === 'chore' && choreDue(c) && c.last !== k).slice(0, MAX_CHORES))
      queue.push({ min: 15, title: c.title, note: c.enough ? `${c.enough} is enough` : 'Any amount counts', id: c.id, kind: 'chore', where: 'home' });
    const left = []; let calls = 0;
    for (const q of queue) {
      const [lo, hi] = WINDOW[q.where] || [0, 24 * 60];
      if (q.where === 'phone' && calls >= 1) { left.push(q); continue; }
      gaps.sort((x, y) => x.a - y.a);
      let spot = null;
      for (const g of gaps) {
        if (g.lunch && (g.used || q.kind !== 'todo' || !['phone', 'computer', 'any'].includes(q.where) || q.min > 20)) continue;
        const start = Math.max(g.a, lo);
        if (start + q.min > Math.min(g.b, hi)) continue;
        if (q.min > 15 && start >= EVENING) continue;
        spot = { g, start }; break;
      }
      if (!spot) { left.push(q); continue; }
      const { g, start } = spot;
      if (start > g.a + 5 && !g.lunch) gaps.push({ a: g.a, b: start }); // keep the earlier part of the gap usable
      g.a = start + q.min + BUFFER; if (g.lunch) g.used = true;
      if (q.where === 'phone') calls++;
      plan.push({ ...q, at: start, lunch: !!g.lunch });
    }
    plan.sort((a, b) => a.at - b.at);
    return { plan, left };
  }

  // ---------- rendering ----------
  let view = 'today', param = '';
  function go(v) { location.hash = v; }
  // Coming back after a while: nothing is "late". Reminders whose time has passed quietly become normal to-dos,
  // and after 2+ days away Today shows a calm welcome with one easy way back in.
  function checkAway() {
    const k = today();
    for (const t of state.items) if (t.kind === 'todo' && t.date && t.date < k && t.time && !todoDone(t)) { t.date = ''; t.time = ''; }
    if (state.seen && daysBetween(state.seen, k) >= 2) state.back = k;
    if (state.seen !== k) { state.seen = k; save(); }
  }
  function easyStep() {
    return activeTodos(today()).map(t => ({ t, s: curStep(t) })).filter(x => x.s && !x.s.wait).sort((a, b) => a.s.min - b.s.min)[0] || null;
  }
  function route() {
    const h = location.hash.slice(1) || 'today';
    [view, param = ''] = h.split('/');
    // #talk (from a home-screen shortcut or widget): open the brain dump already listening.
    if (view === 'talk') { location.replace('#dump'); if (NATIVE) { freshDraft(); autoSave = !state.draft.trim(); startListening(); } return; }
    if (view !== 'dump') stopListening(); else freshDraft();
    render();
    window.scrollTo(0, 0);
    if (view !== 'dump') $('#main').focus({ preventScroll: true }); // screen readers hear the new screen
  }
  let renderedDay = '';
  function render() {
    window.NPNative?.home?.(); // home-screen widgets follow what's on screen
    tickWaits();
    renderedDay = today();
    const empty = !state.items.length;
    const views = { today: empty ? vWelcome : vToday, dump: vDump, thinking: vThinking, review: vReview, plans: vPlans, week: vWeek, p: vPath, l: vList, routines: vRoutines, settings: vSettings, privacy: vPrivacy };
    try { $('#main').innerHTML = (views[view] || vToday)(); if (freshFreeze) { freshFreeze = false; save(); } }
    catch (err) {
      console.error(err);
      $('#main').innerHTML = `<h1>Something went wrong.</h1><p class="m">Your things are still saved.</p><button class="btn p" data-a="go" data-v="settings">Open settings</button>`;
    }
    const showNav = !(empty && view === 'today') && !['dump', 'thinking', 'review'].includes(view);
    $('#nav').hidden = !showNav;
    document.body.classList.toggle('has-nav', showNav);
    document.querySelectorAll('.nav [data-v]').forEach(b => b.classList.toggle('on', b.dataset.v === view || (view === 'p' && b.dataset.v === 'plans')));
    document.querySelectorAll('[data-w]').forEach(el => { el.style.width = Math.round(+el.dataset.w) + '%'; }); // CSP-safe widths
    document.querySelectorAll('[data-h]').forEach(el => el.style.setProperty('--h', el.dataset.h)); // the weekly card's bars
    // Only pop up the keyboard when the person chose to type (it would cover the screen while talking).
    if (view === 'dump' && (param === 'type' || !SR) && !listening) { const ta = $('#dumpText'); if (ta) { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); } }
  }

  function vWelcome() {
    return `<div class="sp"></div><div class="center">
      <h1>What’s on your mind?</h1>
      <button class="bigmic" data-a="talk" aria-label="Tap and talk about what's on your mind"></button>
      <button class="link" data-a="go" data-v="dump/type">or type it</button>
    </div><div class="sp"></div>
    <button class="link quiet" data-a="go" data-v="settings">Settings</button>`;
  }

  const micStatusText = () => listening ? 'Listening… just talk. Tap to pause.' : 'Tap to talk';
  function vDump() {
    const mic = SR
      ? `<div class="center"><button id="micBtn" class="bigmic sm ${listening ? 'on' : ''}" data-a="talk" aria-pressed="${listening}" aria-label="Talk"></button>
         <p id="micStatus" class="m small" role="status">${micStatusText()}</p></div>`
      : `<p class="m small">Type it all out. Tip: the 🎤 on your keyboard lets you talk.</p>`;
    return `<h1>What’s on your mind?</h1>
      ${mic}
      <textarea id="dumpText" data-change="draft" placeholder="passport runs out in March, gym more, laundry piling up, dentist Tuesday at 3…">${esc(state.draft)}</textarea>
      <div class="sp"></div>
      <button class="btn p" data-a="sort">Done</button>
      <button class="btn g" data-a="cancel">Cancel</button>`;
  }

  function vThinking() {
    return `<div class="sp"></div><div class="center"><div class="pulse"></div><h1>Sorting your thoughts…</h1><p class="m">This takes a few seconds.</p></div><div class="sp"></div>`;
  }

  function itemHint(it) {
    switch (it.kind) {
      case 'habit': return [it.time && niceTime(it.time), it.tiny && `Tiny start: ${it.tiny}`, it.anchor, it.days?.length ? it.days.map(d => WD[d]).join(' ') : ''].filter(Boolean).join(' · ');
      case 'chore': return [`About every ${it.every === 1 ? 'day' : it.every + ' days'}`, it.enough && `${it.enough} is enough`].filter(Boolean).join(' · ');
      case 'todo': { const n = realSteps(it).length; return [it.date && `remind ${niceDay(it.date)}${it.time ? ' at ' + niceTime(it.time) : ''}`, n > 1 ? `${n} small steps` : `about ${it.steps[0]?.min || 10} min`, it.due && `by ${niceDay(it.due)}`].filter(Boolean).join(' · '); }
      case 'event': return [it.date ? cap1(niceDay(it.date)) : 'No date yet', niceTime(it.time)].filter(Boolean).join(' ');
      case 'list': { const o = it.items.filter(x => !x.done); return o.length ? `${o.length} to get · ${o.slice(0, 3).map(x => x.t).join(', ')}${o.length > 3 ? '…' : ''}` : 'All got'; }
      case 'park': return it.note || (it.worry ? 'A worry, written down so you can let it go for now' : 'Idea, saved for later');
    }
    return '';
  }

  function vReview() {
    const p = state.pending || [];
    if (!p.length) return `<h1>I didn’t find anything to sort.</h1><button class="btn p" data-a="go" data-v="dump">Try again</button>`;
    const groups = ORDER.map(k => {
      const rows = p.map((it, i) => ({ it, i })).filter(x => x.it.kind === k);
      if (!rows.length) return '';
      return `<div class="grp"><h3><i class="k-${k}"></i>${KINDS[k].label}${KINDS[k].hint ? ' · ' + KINDS[k].hint : ''}</h3>
        ${rows.map(({ it, i }) => `<button class="row" data-a="fix" data-i="${i}"><b>${esc(it.title)}</b><small>${esc(itemHint(it))}</small></button>`).join('')}</div>`;
    }).join('');
    return `<h1>Does this look right?</h1>
      <p class="m small">${p.length} thing${p.length === 1 ? '' : 's'}${state.pendingNote ? ' · ' + esc(state.pendingNote) : ''}. Tap one to fix it.</p>
      ${groups}
      <div class="sp"></div>
      <button class="btn p" data-a="accept">Looks right</button>
      <button class="btn g" data-a="redo">Start over</button>`;
  }

  // Sunday (or Monday, if Sunday was missed): "Look what you did". In the app only, never a ping. Hidden on an empty week: no guilt.
  const WEEK_SEEN = 'neuroplan.weekseen';
  function weekCard() {
    const k = today(), dow = new Date().getDay(), seen = localStorage.getItem(WEEK_SEEN) || '';
    if (!(dow === 0 ? seen < k : dow === 1 && seen < addDays(k, -1))) return '';
    const end = dow === 0 ? k : addDays(k, -1), from = addDays(end, -6), inW = d => !!d && d >= from && d <= end;
    const wins = []; let pieces = 0, mins = 0;
    const days = Array.from({ length: 7 }, (_, n) => addDays(from, n)), per = days.map(d => state.items.reduce((n, t) => n +
      (t.kind === 'todo' ? t.steps.filter(x => x.done && x.doneOn === d).length : t.kind === 'habit' ? (t.log?.[d] ? 1 : 0) : t.kind === 'chore' ? [t.last, t.prev].filter(x => x === d).length : 0), 0));
    const best = Math.max(1, ...per);
    for (const t of state.items) {
      if (t.kind === 'todo') {
        const ds = t.steps.filter(x => x.done && inW(x.doneOn)); if (!ds.length) continue;
        pieces += ds.length; mins += ds.reduce((a, x) => a + (x.took || pieceMin(x)), 0);
        wins.push(todoDone(t) ? `Finished: ${t.title} ✓` : `${ds.length} piece${ds.length === 1 ? '' : 's'} of ${t.title}`);
      } else if (t.kind === 'habit') { const n = Object.keys(t.log || {}).filter(inW).length; if (n) wins.push(`${t.title}: ${n} time${n === 1 ? '' : 's'}`); }
      else if (t.kind === 'chore') { if ([t.last, t.prev].some(inW)) wins.push(`${t.title} done`); }
    }
    if (!wins.length) return '';
    const time = mins < 60 ? `${mins} min` : `about ${Math.round(mins / 30) / 2} h`;
    return `<div class="card week"><span class="label">Your week</span><h1>Look what you did.</h1>
      <div class="weekbars" aria-hidden="true">${per.map((n, i) => `<i data-h="${(n / best).toFixed(2)}"${days[i] === k ? ' class="today"' : ''}></i>`).join('')}</div>
      <ul class="wins">${wins.slice(0, 6).map(w => `<li>${esc(w)}</li>`).join('')}</ul>${wins.length > 6 ? `<p class="m small">…and ${wins.length - 6} more.</p>` : ''}
      ${pieces ? `<p class="m small weeknum">${pieces} piece${pieces === 1 ? '' : 's'} · ${time}</p>` : ''}
      <button class="btn p" data-a="weekok">Nice</button></div>`;
  }
  function vToday() {
    const k = today(), ct = countToday();
    const d = new Date();
    let top = '';
    const t = nowPick();
    if (state.back === k && !ct.rest) {
      const e = easyStep();
      // Dates that passed while away: one at a time, gently, with a new date ready to accept.
      const gone = state.items.filter(x => x.kind === 'todo' && !todoDone(x) && x.due && x.due < k), g = gone[0], gf = g && [roadmap().finish[g.id] || '', addDays(k, 1)].sort().pop(); // never "today": no pressure on the way back
      const passed = g ? `<div class="passed"><p class="m small">One date passed while you were away. That’s okay.</p><h2>${esc(g.title)}</h2>
        ${isHard(g) ? `<p class="m small">It was ${niceDay(g.due)}. If it still matters, a quick call or email often sorts it.</p>
        <div class="chips"><button class="chip" data-a="nodue" data-id="${g.id}">Still needed</button><button class="chip" data-a="park" data-id="${g.id}">Not needed now</button></div>`
        : `<p class="m small">It was ${niceDay(g.due)}. New date?</p>
        <div class="chips"><button class="chip" data-a="setdue" data-id="${g.id}" data-d="${gf}">${esc(cap1(niceDay(gf)))}</button><button class="chip" data-a="go" data-v="p/${g.id}">Pick a date</button><button class="chip" data-a="nodue" data-id="${g.id}">No date</button></div>`}
        ${gone.length > 1 ? `<p class="m small">${gone.length - 1} more like this. You’ll see them one by one.</p>` : ''}</div>` : '';
      return `<p class="date">${WDL[d.getDay()]}</p><div class="card calm welcome"><h1>Welcome back.</h1>
        <p class="m">Nothing is lost. Everything you saved is still here.</p>${passed}
        ${e ? `<p class="m small">An easy way back in:</p><h2>${esc(e.s.t)}</h2><p class="m small">${e.s.min} min</p>
          <button class="btn p" data-a="backstart" data-id="${e.t.id}">Start with this</button>` : ''}
        <button class="${e ? 'link quiet' : 'btn p'}" data-a="backok">Show me today</button></div>`;
    }
    // A finite day: "Today: 3 pieces · about 35 min", one tick per piece. When they're done (or it's late), the day closes.
    const pcsAll = piecesOn(k), dtAll = doneToday(), totAll = dtAll + pcsAll.length;
    const minsAll = state.items.reduce((n, x) => n + (x.kind === 'todo' ? x.steps.filter(s => s.doneOn === k).reduce((a, s) => a + pieceMin(s), 0) : 0), 0) + pcsAll.reduce((a, p) => a + pieceMin(p.s), 0);
    const dayline = totAll && !ct.rest ? `<p class="dayline">${pcsAll.length ? `Today: ${totAll} piece${totAll === 1 ? '' : 's'} · about ${minsAll} min` : 'Today’s pieces are done ✓'} <span class="ticks" aria-hidden="true">${'<i class="d"></i>'.repeat(dtAll)}${'<i></i>'.repeat(pcsAll.length)}</span></p>` : '';
    const evening = !ct.rest && !ct.more && !(t && t.time) && ((dtAll > 0 && !pcsAll.length) || dayNowMin() >= dayEndMin() - 120);
    if (ct.rest) {
      top = `<div class="card calm"><h1>Today was enough.</h1><p class="m">Everything waits for tomorrow. No more nudges today. Rest is part of the plan.</p>
        <button class="btn g" data-a="unrest">Actually, I’m back</button></div>`;
    } else if (evening) {
      const tm = [...pcsAll, ...piecesOn(addDays(k, 1))].slice(0, 2).map(p => p.s.wait ? `check ${p.s.t}` : p.s.t);
      top = `<div class="card evening"><h1>Today’s done.</h1>
        <p class="m">${tm.length ? `Tomorrow: ${esc(joinAnd(tm))}.` : 'Nothing is planned for tomorrow yet.'}${pcsAll.length ? ' What’s left moves there by itself.' : ''}</p>
        <p class="m">You can put it down now.</p>
        <button class="btn p" data-a="rest">Put it down</button>
        <button class="link quiet" data-a="more">One more thing</button></div>`;
    } else if (ct.n >= 3 && !ct.more && t) {
      top = `<div class="card calm"><h1>3 things done today.</h1><p class="m">That’s a good day. Anything else is a bonus.</p>
        <button class="btn g" data-a="more">One more</button></div>`;
    } else if (t) {
      const s = curStep(t), rs = realSteps(t), di = rs.filter(x => x.done).length;
      const pcs = piecesOn(k), isPiece = pcs.some(p => p.t === t), dt = doneToday(), tot = dt + pcs.length;
      const then = isPiece ? pcs.filter(p => p.t !== t).slice(0, 1).map(p => `<p class="m small then">Then: ${esc(p.s.wait ? `Check: ${p.s.t}` : p.s.t)} · ${pieceMin(p.s)} min</p>`).join('') : '';
      if (s.wait) {
        top = `<div class="card"><span class="label">Check</span><h1>Has this finished?</h1><p>${esc(s.t)}</p><p class="m small">${esc(t.title)}</p>
          <button class="btn p" data-a="waitdone" data-id="${t.id}">Yes, it’s done</button>
          <button class="btn g" data-a="waitmore" data-id="${t.id}">Not yet</button></div>`;
      } else {
        top = `<div class="card"><span class="label">Now</span>
          <h1>${esc(s.t)}</h1>
          <p class="m"><span class="mins">about ${s.min} min</span></p>
          ${rs.length > 1 ? `<p class="m small gain">${esc(t.title)} · ${pct(t)}% → ${pct(t, s)}%</p>` : ''}${isPiece && /^(Tight|Its date)/.test(track(t)?.txt || '') ? trackHtml(t) : ''}
          ${s.pickup ? `<p class="m small pickup">Pick up: ${esc(s.pickup)}</p>` : ''}
          <button class="btn p" data-a="start" data-id="${t.id}">Just start (2 min)</button>
          <button class="link quiet" data-a="whynot" data-id="${t.id}">Not now</button>${then}</div>`;
      }
    } else {
      top = `<div class="card calm"><h1>Nothing you need to do right now.</h1><p class="m">If something’s on your mind, tap the mic.</p></div>`;
    }
    // Small things: appointments today, habits due today, chores due.
    const ev = state.items.filter(i => i.kind === 'event' && i.date === k).sort((a, b) => (a.time || '') < (b.time || '') ? -1 : 1);
    const hb = state.items.filter(i => i.kind === 'habit' && habitDue(i, k));
    const ch = state.items.filter(i => i.kind === 'chore' && (choreDue(i) || i.last === k));
    const rem = state.items.filter(t => t.kind === 'todo' && t.date === k && t.time).sort((a, b) => a.time < b.time ? -1 : 1);
    const timed = [
      ...rem.map(t => { const dn = todoDone(t), s = curStep(t); return { done: dn, html: `<button class="tick ${dn ? 'done' : ''}" data-a="tdone" data-id="${t.id}" ${dn ? 'disabled' : ''}><span class="ring ev">${esc(niceTime(t.time))}</span><div><b>${esc(s ? s.t : t.title)}</b><small>${dn ? 'done' : 'Reminder'}</small></div></button>` }; }),
      ...ev.map(e => ({ done: false, html: `<div class="tick"><span class="ring ev">${esc(niceTime(e.time) || 'today')}</span><div><b>${esc(e.title)}</b><small>Appointment</small></div></div>` })),
    ];
    const soft = [
      ...hb.map(h => { const dn = !!h.log?.[k]; return { done: dn, html: `<button class="tick ${dn ? 'done' : ''}" data-a="habit" data-id="${h.id}" aria-pressed="${dn}"><span class="ring ${dn ? 'd' : ''}"></span><div><b>${esc(h.title)}</b><small>${esc(dn ? 'done' : habitMissedYesterday(h) ? `Easy version today: ${h.tiny || 'just 2 minutes'}` : [h.anchor, h.tiny].filter(Boolean).join(' · '))}</small></div></button>` }; }),
      ...ch.map(c => { const dn = c.last === k; return { done: dn, html: `<button class="tick ${dn ? 'done' : ''}" data-a="chore" data-id="${c.id}" aria-pressed="${dn}"><span class="ring ${dn ? 'd' : ''}"></span><div><b>${esc(c.title)}</b><small>${esc(dn ? 'done, that counts' : c.enough ? `${c.enough} is enough` : 'any amount counts')}</small></div></button>` }; }),
    ];
    // Just one thing: only what has a time stays in view. Habits and chores fold behind a quiet link, and so do done ones.
    const rows = [...timed, ...soft], open = rows.filter(r => !r.done), done = rows.filter(r => r.done);
    const timedOpen = timed.filter(r => !r.done), softOpen = soft.filter(r => !r.done);
    const list = `${timedOpen.length ? `<p class="sub">At a set time</p><div>${timedOpen.map(r => r.html).join('')}</div>` : ''}
      ${softOpen.length || done.length ? `<details class="park"><summary>${softOpen.length ? `+${softOpen.length} small thing${softOpen.length === 1 ? '' : 's'}, no rush` : `Done today (${done.length}) ✓`}</summary>
        ${softOpen.map(r => r.html).join('')}${softOpen.length && done.length ? `<p class="sub">Done today ✓</p>` : ''}${done.map(r => r.html).join('')}</details>` : ''}`;
    const reminded = NATIVE ? state.nudges : state.calDay === k;
    // Only one thing here now: an honest line if the phone blocks nudges. The rest lives in the "⋯" menu.
    const actions = nudgeBlocked() ? `<p class="m small remind">Your phone is holding nudges back. <button class="link inline" data-a="nudgeset">Fix it (1 min)</button></p>` : '';
    const dateRow = `<div class="daterow"><p class="date">${WDL[d.getDay()]}</p><button class="more" data-a="todaymenu" aria-label="More">⋯</button></div>`;
    if (ct.rest) return `<p class="date">${WDL[d.getDay()]}</p>${top}${ev.length ? `<p class="sub">Still on today</p><div>${ev.map(e => `<div class="tick"><span class="ring ev">${esc(niceTime(e.time) || 'today')}</span><div><b>${esc(e.title)}</b><small>Appointment</small></div></div>`).join('')}</div>` : ''}`;
    return `${dateRow}${weekCard()}${evening && pcsAll.length ? '' : dayline}${top}${evening ? '' : actions}${list}`;
  }

  function vPlans() {
    const todos = state.items.filter(i => i.kind === 'todo');
    const open = todos.filter(t => !todoDone(t)), fin = todos.filter(todoDone);
    const ev = state.items.filter(i => i.kind === 'event' && (!i.date || i.date >= today())).sort((a, b) => ((a.date || '9') + (a.time || '')) < ((b.date || '9') + (b.time || '')) ? -1 : 1);
    const park = state.items.filter(i => i.kind === 'park');
    const prow = t => {
      const rs = realSteps(t), dn = rs.filter(s => s.done).length, s = curStep(t);
      return `<button class="row" data-a="go" data-v="p/${t.id}"><b>${esc(t.title)}</b>
        <small>${s ? `${pct(t)}% · ${s.wait ? `waiting: ${esc(s.t)}` : `next: ${esc(s.t)}`}${track(t) ? ` · ${esc(track(t).txt.replace(/^./, c => c.toLowerCase()))}` : ''}` : 'finished'}</small>
        <div aria-hidden="true" class="bar"><span data-w="${rs.length ? dn / rs.length * 100 : 0}"></span></div></button>`;
    };
    const lists = state.items.filter(i => i.kind === 'list');
    return `<h1>Plans</h1>${open.length ? `<button class="btn g" data-a="go" data-v="week">See the week</button>` : ''}
      ${lists.length ? `<div class="grp"><h3><i class="k-list"></i>Lists</h3>${lists.map(l => `<button class="row" data-a="go" data-v="l/${l.id}"><b>${esc(l.title)}</b><small>${esc(itemHint(l))}</small></button>`).join('')}</div>` : ''}
      ${open.length ? `<div class="grp"><h3><i class="k-todo"></i>To-dos & projects</h3>${open.map(prow).join('')}</div>` : `<p class="m">No to-dos. Lovely.</p>`}
      ${ev.length ? `<div class="grp"><h3><i class="k-event"></i>Coming up</h3>${ev.map(e => `<button class="row" data-a="item" data-id="${e.id}"><b>${esc(e.title)}</b><small>${esc(itemHint(e))}</small></button>`).join('')}</div>` : ''}
      ${park.length ? `<details class="park"><summary>Parked, not for now (${park.length})</summary>${park.map(e => `<button class="row" data-a="item" data-id="${e.id}"><b>${esc(e.title)}</b><small>${esc(itemHint(e))}</small></button>`).join('')}</details>` : ''}
      ${fin.length ? `<details class="park"><summary>Finished (${fin.length})</summary>${fin.map(prow).join('')}</details>` : ''}`;
  }

  // The goals' roadmap for the next 7 days: which small piece lands on which day.
  function vWeek() {
    const k0 = today(), r = roadmap(), days = Array.from({ length: 7 }, (_, n) => addDays(k0, n));
    const todos = state.items.filter(t => t.kind === 'todo');
    const html = days.map(k => {
      const done = k === k0 ? todos.flatMap(t => t.steps.filter(x => x.doneOn === k0).map(x => ({ t, s: x, done: true }))) : [];
      const ps = [...done, ...piecesOn(k)];
      const ends = todos.filter(t => !todoDone(t) && (t.due || r.finish[t.id]) === k);
      return `<div class="rday${k === k0 ? ' today' : ''}"><h3>${esc(cap1(niceDay(k)))}</h3>
        ${ps.length ? ps.map(p => `<button class="rpiece${p.done ? ' done' : ''}" data-a="go" data-v="p/${p.t.id}"><b>${esc(p.s.wait ? `Check: ${p.s.t}` : p.s.t)}${p.done ? ' ✓' : ''}</b><small>${esc(p.t.title)} · ${pieceMin(p.s)} min</small></button>`).join('') : '<p class="m small">Free</p>'}
        ${ends.map(t => `<p class="m small">Finish line: ${esc(t.title)}</p>`).join('')}</div>`;
    }).join('');
    const later = todos.reduce((n, t) => n + t.steps.filter((x, i) => !x.done && (r.day.get(`${t.id}:${i}`) || '') > days[6]).length, 0);
    return `<button class="link" data-a="go" data-v="plans" aria-label="Back to plans">‹ Plans</button>
      <h1>Your week</h1><p class="m">Small pieces, spread out. If a day doesn’t happen, the rest moves along by itself.</p>
      <div class="roadmap">${html}</div>${later ? `<p class="m small">After that: ${later} more piece${later === 1 ? '' : 's'}.</p>` : ''}`;
  }
  function vPath() {
    const t = state.items.find(i => i.id === param && i.kind === 'todo');
    if (!t) return `<h1>Not found</h1><button class="btn" data-a="go" data-v="plans">Back to plans</button>`;
    const cur = curStep(t);
    return `<button class="link" data-a="go" data-v="plans" aria-label="Back to plans">‹ Plans</button>
      <h1>${esc(t.title)}</h1><p class="m">${pct(t)}% of the way there</p><div aria-hidden="true" class="bar"><span data-w="${pct(t)}"></span></div>${trackHtml(t)}
      <div class="path">
        ${t.steps.map((s, i) => { const d = !s.done ? stepDay(t, s) : null;
          return `<button class="node ${s.done ? 'done' : s === cur ? 'now' : 'later'} ${s.wait ? 'wait' : ''}" data-a="step" data-id="${t.id}" data-i="${i}">
          <span class="dot"></span><span>${s === cur ? '<span class="tag">You’re here</span>' : ''}<b>${esc(s.t)}</b>
          <small>${s.wait ? `about ${s.wait >= 14 ? Math.round(s.wait / 7) + ' weeks' : s.wait + ' days'}${s.until && !s.done ? ` · check ${niceDay(s.until)}` : ''}` : `${s.min} min`}${d && d !== today() ? ` · ${niceDay(d)}` : ''}</small></span></button>`; }).join('')}
        ${!todoDone(t) && (t.due || roadmap().finish[t.id]) ? `<div class="node finish"><span class="dot"></span><span><b>Finish line · ${niceDay(t.due || roadmap().finish[t.id])}</b></span></div>` : ''}
      </div>
      ${t.link ? linkBtn(t.link) : ''}
      <button class="btn g" data-a="editsteps" data-id="${t.id}">Edit steps</button>
      <label class="field">Finish by<input type="date" value="${t.due || ''}" data-change="due" data-id="${t.id}"></label>
      ${t.date ? `<div class="two"><label class="field">Remind me on<input type="date" value="${t.date}" data-change="field" data-f="date" data-id="${t.id}"></label>
        <label class="field">At<input type="time" value="${t.time || ''}" data-change="field" data-f="time" data-id="${t.id}"></label></div>` : ''}
      ${t.due ? `<label class="toggle"><input type="checkbox" ${isHard(t) ? 'checked' : ''} data-change="hard" data-id="${t.id}"><span><b>This date can’t move</b><br><small>Like a tax or form deadline</small></span></label>` : ''}
      <label class="field">Name<input value="${esc(t.title)}" maxlength="120" data-change="field" data-f="title" data-id="${t.id}"></label>
      ${kindChips(t)}
      <p class="m small">Tap a step to tick it off.</p>
      <div class="sp"></div>
      <button class="btn g danger" data-a="del" data-id="${t.id}">Remove this plan</button>`;
  }

  function vList() {
    const l = state.items.find(i => i.id === param && i.kind === 'list');
    if (!l) return `<h1>Not found</h1><button class="btn" data-a="go" data-v="plans">Back to plans</button>`;
    const open = l.items.map((x, i) => ({ x, i })).filter(o => !o.x.done), got = l.items.map((x, i) => ({ x, i })).filter(o => o.x.done);
    const row = ({ x, i }) => `<button class="tick ${x.done ? 'done' : ''}" data-a="litem" data-id="${l.id}" data-i="${i}" aria-pressed="${x.done}"><span class="ring ${x.done ? 'd' : ''}"></span><div><b>${esc(x.t)}</b></div></button>`;
    return `<button class="link" data-a="go" data-v="plans" aria-label="Back to plans">‹ Plans</button>
      <h1>${esc(l.title)}</h1>
      <div class="addrow"><input id="lAdd" data-id="${l.id}" placeholder="Add something…" maxlength="160" autocomplete="off"><button class="btn p" data-a="ladd" data-id="${l.id}">Add</button></div>
      ${open.length ? `<div>${open.map(row).join('')}</div>` : `<p class="m">${l.items.length ? 'Got everything.' : 'Nothing on it yet. Say “add milk to groceries”.'}</p>`}
      ${got.length ? `<details class="park"><summary>Got (${got.length}) ✓</summary>${got.map(row).join('')}<button class="btn g" data-a="lclear" data-id="${l.id}">Clear these</button></details>` : ''}
      <div class="sp"></div>
      <button class="btn g danger" data-a="del" data-id="${l.id}">Remove this list</button>`;
  }

  function vRoutines() {
    const hb = state.items.filter(i => i.kind === 'habit'), ch = state.items.filter(i => i.kind === 'chore');
    const k = today();
    const dots = h => Array.from({ length: 14 }, (_, n) => { const d = addDays(k, n - 13); return `<i class="${h.log?.[d] ? 'd' : ''} ${habitDue(h, d) ? '' : 'x'}"></i>`; }).join('');
    const hits = h => { let due = 0, done = 0; for (let n = 0; n < 14; n++) { const d = addDays(k, -n); if (d < h.created) break; if (habitDue(h, d)) { due++; if (h.log?.[d]) done++; } } return { due, done }; };
    return `<h1>Routines</h1><p class="m">No streaks to lose. Just come back.</p>
      ${hb.length ? `<div class="grp"><h3><i class="k-habit"></i>Habits</h3>${hb.map(h => { const x = hits(h); return `<button class="row" data-a="item" data-id="${h.id}"><b>${esc(h.title)}</b>
        <small>${habitMissedYesterday(h) ? `Easy version today: ${esc(h.tiny || 'just 2 minutes')}` : x.done ? `${x.done} time${x.done === 1 ? '' : 's'} in the last 2 weeks` : esc([h.anchor, h.tiny].filter(Boolean).join(' · '))}</small>
        <div class="dots" aria-hidden="true">${dots(h)}</div></button>`; }).join('')}</div>` : ''}
      ${ch.length ? `<div class="grp"><h3><i class="k-chore"></i>Chores</h3>${ch.map(c => { const f = choreFresh(c); return `<button class="row" data-a="item" data-id="${c.id}"><b>${esc(c.title)}</b>
        <small>${c.last === k ? 'Done today' : choreDue(c) ? 'Due now' : f < .35 ? 'Due soon' : 'Fine for now'}</small>
        <div aria-hidden="true" class="bar chore"><span data-w="${f * 100}"></span></div></button>`; }).join('')}</div>` : ''}
      ${!hb.length && !ch.length ? `<p class="m">Nothing yet. Tell me about things you want to do regularly, like “read Quran after Fajr” or “laundry once a week”.</p>` : ''}`;
  }

  function vSettings() {
    const a = state.ai;
    return `<h1>Settings</h1>
      <div class="box"><h2>AI helper</h2>
        <p class="m small">Sorts your brain dump and breaks things into small steps. Off means everything stays on this phone and a simpler offline sorter is used.</p>
        <label class="toggle"><input type="checkbox" ${a.enabled ? 'checked' : ''} data-change="ai-on"><span><b>Use the AI helper</b></span></label>
        ${a.enabled ? (a.key
          ? `<p>🔑 Key saved on this phone (ending …${esc(a.key.slice(-4))}).</p><button class="btn danger" data-a="ai-forget">Remove key</button>`
          : `<label class="field">Your Claude API key<input type="password" autocomplete="off" spellcheck="false" placeholder="sk-ant-…" data-change="ai-key"></label>
             <p class="m small">Stored only on this phone. Never put it in GitHub or send it to anyone.</p>`) : ''}
        ${a.inTok ? `<p class="m small">Used so far: about $${aiCost().toFixed(3)} (estimate).</p>` : ''}
      </div>
      <div class="box"><h2>Reminders</h2><p class="m small">${esc(dayLine())}</p>
        <button class="btn" data-a="day">Change my hours</button>
        ${NATIVE ? `<label class="toggle"><input type="checkbox" ${state.nudges ? 'checked' : ''} data-change="nudges"><span><b>Nudges</b><br><small>One morning buzz, plus times you set</small></span></label>
          ${state.nudges ? `<button class="btn g" data-a="nudgeset">Check nudges can reach you</button>` : ''}`
        : `<button class="btn g" data-a="loop">Add the daily “set reminders” nudge again</button>`}
      </div>
      <div class="box"><h2>Backup</h2><p class="m small">Saves everything except your key to a file.</p>
        <button class="btn" data-a="export">Save a backup file</button>
        ${readBackups().length ? `<button class="btn g" data-a="backups">Go back to an earlier day</button>` : ''}
        <label class="btn">Load a backup file<input type="file" accept="application/json" data-change="import" hidden></label>
      </div>
      <div class="box"><h2>After a step</h2>
        <label class="field">When you finish a piece<select data-change="after">
          ${[['ask', 'Ask me (keep going, or back to the plan)'], ['go', 'Always keep going'], ['back', 'Always back to the plan']].map(([v, l]) => `<option value="${v}" ${(localStorage.getItem(AFTER_KEY) || 'ask') === v ? 'selected' : ''}>${l}</option>`).join('')}
        </select></label></div>
      <div class="box"><h2>Privacy</h2><p class="m small">No account, no ads, no tracking.</p><button class="btn g" data-a="go" data-v="privacy">What stays on this phone</button></div>
      <div class="box"><h2>Start fresh</h2><button class="btn danger" data-a="reset">Erase everything on this phone</button></div>
      <p class="m small">NeuroPlan v${VERSION}</p>`;
  }

  // One plain screen: where each kind of data goes. Only true statements; keep in step with the CSP (connect-src).
  function vPrivacy() {
    return `<button class="link" data-a="go" data-v="settings" aria-label="Back to settings">‹ Settings</button>
      <h1>Your privacy</h1><div class="privacy">
      <h2>Stays on this phone</h2><p class="m">Everything you save: plans, routines, lists, what you’ve done. There’s no account and no NeuroPlan server. No ads, no tracking, no analytics.</p>
      <h2>Talking</h2><p class="m">When you tap the mic, your phone’s own speech service turns your voice into text${NATIVE ? ' (on most phones that’s Google’s)' : ' (in Chrome, that’s Google’s)'}. Only the words come back to NeuroPlan.</p>
      <h2>The AI helper</h2><p class="m">${state.ai.enabled ? 'It’s on.' : 'It’s off.'} When it’s on, what you say or type to be sorted, and steps to break down, go to Anthropic (the makers of Claude) with your own key. The key stays on this phone. When it’s off, nothing leaves the phone.</p>
      <h2>Backups</h2><p class="m">A copy is kept on this phone each day. A backup file goes only where you choose to save or send it.</p>
      <h2>Take it with you, or delete it</h2><p class="m">Save a backup file to keep everything. Erase everything removes it all from this phone.</p>
      <button class="btn" data-a="export">Save a backup file</button><button class="btn g" data-a="go" data-v="settings">Back to settings</button></div>`;
  }

  // ---------- sheets, focus, toast ----------
  // Dialog focus: on open, focus moves into the sheet or timer and the page behind goes inert
  // (Tab and screen readers can't reach it). On close, focus goes back to what opened it.
  let modalReturn = null, modalKey = null;
  const layerOpen = () => !$('#sheet').hidden || !$('#focus').hidden;
  function modalSync() {
    const f = $('#focus'), s = $('#sheet'), top = !f.hidden ? f : !s.hidden ? s : null;
    $('#main').inert = $('#nav').inert = !!top;
    s.inert = top === f && !s.hidden; // the timer sits above a sheet
  }
  function modalOpen(el) {
    const a = document.activeElement;
    if (!modalReturn && a && a !== document.body && !a.closest('#sheet, #focus, #toast')) { modalReturn = a; modalKey = { a: a.dataset.a, id: a.dataset.id }; }
    modalSync(); el.focus({ preventScroll: true });
  }
  function modalClosed() {
    modalSync();
    setTimeout(() => { // after any re-render; skip if another sheet or the timer opened meanwhile
      if (layerOpen() || !modalReturn) return;
      let el = modalReturn.isConnected && !modalReturn.closest('[inert], [hidden]') ? modalReturn : null;
      if (!el && modalKey.a) el = document.querySelector(`:is(#main, #nav) [data-a="${CSS.escape(modalKey.a)}"]${modalKey.id ? `[data-id="${CSS.escape(modalKey.id)}"]` : ''}`);
      (el || $('#main')).focus({ preventScroll: true });
      modalReturn = modalKey = null;
    }, 0);
  }
  function sheet(html) {
    const s = $('#sheet'), b = s.querySelector('.sheet-body'); b.innerHTML = html; s.hidden = false;
    b.setAttribute('aria-label', b.querySelector('h2')?.textContent || 'NeuroPlan');
    modalOpen(b);
  }
  function closeSheet() {
    const s = $('#sheet'); if (s.hidden) return;
    const u = s.querySelector('.donecard') && pendingUndo; pendingUndo = null;
    s.hidden = true; modalClosed();
    if (u) undoBar(u);
  }
  let toastTimer;
  function toast(msg, undo, extra = '') {
    const t = $('#toast');
    t.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button data-a="undo">Undo</button>' : ''}${extra}`;
    t.hidden = false; lastUndo = undo || null;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; lastUndo = null; }, undo ? (msg.length > 70 ? 9000 : 6000) : 3000);
  }
  let lastUndo = null;
  // A small "Done ✓ · Undo" bar at the bottom for 5 seconds (instead of an Undo button in the card).
  let undoTimer = null;
  function undoBar(undo) {
    let u = $('#undobar'); if (!u) { u = document.createElement('div'); u.id = 'undobar'; u.className = 'undobar'; u.setAttribute('role', 'status'); document.body.appendChild(u); }
    u.innerHTML = `<span>Done ✓</span><button class="link" data-a="undo">Undo</button>`; u.classList.remove('out'); u.hidden = false; lastUndo = undo;
    clearTimeout(undoTimer); undoTimer = setTimeout(() => { u.classList.add('out'); undoTimer = setTimeout(() => { u.hidden = true; if (lastUndo === undo) lastUndo = null; }, 400); }, 5000);
  }
  let pendingUndo = null;
  const hideUndoBar = () => { const u = $('#undobar'); if (u) u.hidden = true; clearTimeout(undoTimer); };
  // Close a calm sheet by itself after a while, unless the person has touched it.
  function autoClose(sel, ms) {
    const el = $('#sheet ' + sel); if (!el) return;
    let touched = false; el.addEventListener('pointerdown', () => { touched = true; }, { once: true });
    setTimeout(() => { if (!touched && el.isConnected && !$('#sheet').hidden) closeSheet(); }, ms);
  }
  const AFTER_KEY = 'neuroplan.after'; // after a step: ask (default) | go (keep going) | back (back to the plan)
  const snapshot = () => JSON.stringify({ items: state.items, today: state.today });
  const undoable = (msg, before, extra) => toast(msg, () => { const b = JSON.parse(before); state.items = b.items; state.today = b.today; save(); render(); }, extra);

  // ---------- focus timer (used by "Start" and by "I have some time") ----------
  // A pick is one thing to do: { type: 'todo' | 'chore' | 'habit', id, title, sub, min, partial }
  // partial = the step is longer than the time you have, so you just start it.
  // The timer counts UP and softly fills toward the guess, then calmly carries on. Nothing to fail.
  let focusTimer = null, focusPick = null, focusStart = 0;
  const focusMin = () => Math.round((Date.now() - focusStart) / 60e3);
  function startFocus(p, minutes) {
    focusPick = p; focusStart = Date.now();
    localStorage.setItem(FOCUS_KEY, JSON.stringify({ id: p.id, at: focusStart })); // so a Done from the notification still knows the minutes
    window.NPNative?.timer?.({ id: p.id, title: p.title, min: Math.max(1, minutes), startedAt: focusStart }); // the ongoing count-up notification
    const est = Math.max(1, minutes);
    $('#toast').hidden = true; closeSheet();
    const f = $('#focus');
    f.innerHTML = `<p class="m">${esc(p.sub || '')}</p><div class="sp"></div><h1>${esc(p.title)}</h1>${p.pickup ? `<p class="m small pickup">Pick up: ${esc(p.pickup)}</p>` : ''}${p.link ? linkBtn(p.link) : ''}${usualHtml(p.usual)}${p.talky ? `<p class="m small" id="fscriptbtn"><button class="link inline" data-a="script" data-id="${p.id}">Help me say it</button></p><div id="fscript" hidden></div>` : ''}
      <div class="clock up" id="clock"></div><div aria-hidden="true" class="bar soft"><span id="ffill"></span></div>
      <p class="m" id="fnote">${p.partial ? `Just the first ${minutes} minutes. Stopping after is fine.` : 'Two minutes is enough. Keep going only if you want to.'}</p><div class="sp"></div>
      ${p.look ? `<button class="btn p" data-a="fpart">I looked ✓</button><button class="btn" data-a="lookreal">I’m doing it now</button>` // a look counts as a start, never as finishing the step
        : p.partial ? `<button class="btn p" data-a="fdone">I finished it</button><button class="btn" data-a="fpart">I made a start</button>`
        : `<button class="btn p" data-a="fdone">Done</button>`}
      <button class="btn g" data-a="fclose">Pause here</button>`;
    f.hidden = false; modalOpen(f);
    let past = false;
    const tick = () => {
      const sec = Math.floor((Date.now() - focusStart) / 1e3), m = Math.floor(sec / 60), el = $('#clock'), fill = $('#ffill');
      if (el) el.textContent = m < 1 ? 'Just started' : `${m} min so far`;
      const f = Math.min(1, sec / (est * 60));
      if (fill) fill.style.width = Math.round(100 * f) + '%';
      if (el) el.style.setProperty('--p', f.toFixed(3)); // for the ring: 0 to 1 toward the guess
      if (!past && sec >= est * 60) { past = true; const n = $('#fnote'); if (n) n.textContent = `That was the ${est} min guess. No rush: carry on, or stop here.`; }
    };
    tick(); clearInterval(focusTimer); focusTimer = setInterval(tick, 1000);
  }
  // "You usually take about 12 min": the middle of real times for similar steps (3 or more), never a judgement.
  function usualMin(s) {
    if (!s || s.wait) return 0;
    const xs = [];
    for (const t of state.items) if (t.kind === 'todo') for (const x of t.steps)
      if (x !== s && x.took && !x.wait && x.min >= s.min / 2 && x.min <= s.min * 2 && (s.where === 'any' || !x.where || x.where === s.where)) xs.push(x.took);
    if (xs.length < 3) return 0;
    xs.sort((a, b) => a - b); return Math.max(1, Math.round(xs[xs.length >> 1]));
  }
  const usualHtml = u => u ? `<p class="m small usual">You usually take about ${u} min for things like this.</p>` : '';
  function openFocus(t) {
    const s = curStep(t); if (!s) return;
    quick = null;
    startFocus({ type: 'todo', id: t.id, title: s.t, sub: realSteps(t).length > 1 ? t.title : '', min: s.min, pickup: s.pickup, link: t.link, usual: usualMin(s), talky: TALKY.test(s.t) }, s.min);
  }
  // "Pause here": the minutes count, the piece moves a little, and one optional line says where to pick up.
  function pauseSheet(p, m) {
    const it = p && find(p.id), s = it?.kind === 'todo' ? curStep(it) : null;
    if (!it || m < 1) { toast('Paused. It’s here when you’re ready.'); return; }
    if (!s) { toast(`${m} min done. That counts.`); return; }
    s.spent = (s.spent || 0) + m; it.skips = 0; save(); render();
    sheet(`<h2>${m} min done. That counts.</h2>${it.steps.length > 1 ? `<p class="m small">${esc(it.title)} is at ${pct(it)}% now.</p>` : ''}
      <label class="field">Where did you stop? (optional)<input id="pickup" maxlength="120" value="${esc(s.pickup || '')}" placeholder="Page 2, the address part"></label>
      <button class="btn p" data-a="pausesave" data-id="${it.id}">Okay</button>`);
  }
  const FOCUS_KEY = 'neuroplan.focus';
  // Minutes on the timer for this item, if one was running (even if the app was closed since). Clears it.
  function focusTook(id) {
    let f = null; try { f = JSON.parse(localStorage.getItem(FOCUS_KEY)); } catch {} localStorage.removeItem(FOCUS_KEY);
    const m = f && f.id === id ? Math.round((Date.now() - f.at) / 60e3) : 0;
    return m >= 1 && m <= 240 ? m : undefined;
  }
  function closeFocus() { const f = $('#focus'); clearInterval(focusTimer); if (f.hidden) return; f.hidden = true; localStorage.removeItem(FOCUS_KEY); modalClosed(); window.NPNative?.timer?.(null); }
  // Mark a pick as done (or "made a start", which also counts as a win).
  function completePick(p, started, took) {
    const it = find(p.id); if (!it) return;
    const k = today(), before = snapshot();
    if (p.type === 'todo' && !started) { finishStep(it, took); return; }
    if (p.type === 'todo') { it.skips = 0; const s = curStep(it); if (s && took >= 1) s.spent = (s.spent || 0) + took; }
    if (p.type === 'chore') { it.prev = it.last; it.last = k; }
    if (p.type === 'habit') { it.log = it.log || {}; it.log[k] = 1; }
    countToday().n++; save(); render();
    undoable(started ? 'Good start. That counts.' : 'Done. That counts.', before);
  }

  // ---------- "I have some time": one small thing that fits ----------
  let quick = null, quickPlace = '', quickPlaceAt = 0, quickEnergy = 'ok'; // quick = { min, place, until, seen, swaps, cur }
  const PLACE_LABEL = { work: 'At work', home: 'At home', out: 'Out' };
  function quickCandidates(minutes, place, energy) {
    const low = energy === 'low';
    const k = today(), ok = PLACE_OK[place] || PLACE_OK.home, out = [];
    const nowD = new Date(), m = nowD.getHours() * 60 + nowD.getMinutes();
    const openNow = w => { const win = WINDOW[w]; return !win || (m >= win[0] && m + 5 <= win[1]); }; // no calls before offices open
    const todos = activeTodos(k).map(t => ({ t, s: curStep(t) })).filter(x => !x.s.wait && ok.includes(x.s.where || 'any') && openNow(x.s.where))
      .filter(x => !low || !/\b(call|ring|phone|meeting|talk to)\b/i.test(x.s.t)); // low energy: no calls
    const fits = x => x.s.min <= (low ? Math.min(minutes, 5) : minutes), soon = x => x.t.due && daysBetween(k, x.t.due) <= 14;
    const asTodo = (x, partial) => ({ type: 'todo', id: x.t.id, title: x.s.t, min: partial ? minutes : x.s.min, partial,
      sub: [realSteps(x.t).length > 1 ? x.t.title : '', x.t.why].filter(Boolean).join(' · ') });
    // 1. a next step with a deadline coming, 2. one you've put off, 3. a chore's "enough" version (at home),
    // 4. any other step that fits, 5. a habit's tiny version, 6. just starting the top one.
    todos.filter(x => fits(x) && soon(x)).forEach(x => out.push(asTodo(x)));
    todos.filter(x => fits(x) && x.t.skips > 0).forEach(x => out.push(asTodo(x)));
    if (place === 'out') state.items.filter(l => l.kind === 'list' && l.items.some(x => !x.done)).forEach(l => {
      const o = l.items.filter(x => !x.done);
      out.push({ type: 'list', id: l.id, title: `${l.title}: ${o.length} thing${o.length === 1 ? '' : 's'}`, sub: o.slice(0, 3).map(x => x.t).join(', ') + (o.length > 3 ? '…' : ''), min: Math.min(minutes, 20) });
    });
    if (place === 'home' && (minutes >= 10 || low)) state.items.filter(c => c.kind === 'chore' && choreDue(c) && c.last !== k)
      .forEach(c => out.push({ type: 'chore', id: c.id, title: low ? `${c.title}: just 5 minutes` : c.enough ? `${c.title}: just ${c.enough}` : c.title, sub: 'Any amount counts', min: low ? Math.min(minutes, 5) : Math.min(minutes, 15) }));
    todos.filter(fits).forEach(x => out.push(asTodo(x)));
    state.items.filter(h => h.kind === 'habit' && habitDue(h, k) && !h.log?.[k] && ok.includes(h.where || 'any'))
      .forEach(h => out.push({ type: 'habit', id: h.id, title: h.tiny ? `${h.title}: ${h.tiny}` : h.title, sub: 'The tiny version counts', min: Math.min(minutes, low ? 5 : 10) }));
    todos.filter(x => !fits(x)).slice(0, 1).forEach(x => out.push(low ? { ...asTodo(x, true), min: Math.min(minutes, 2), look: true } : asTodo(x, true)));
    const seen = new Set();
    return out.filter(p => !seen.has(p.type + p.id) && seen.add(p.type + p.id));
  }
  function quickSheet() {
    const D = state.day, now = new Date(), m = now.getHours() * 60 + now.getMinutes();
    const atWork = D.workDays.includes(now.getDay()) && m >= toMin(D.workStart) && m < toMin(D.workEnd);
    if (!quickPlace || Date.now() - quickPlaceAt > 2 * 3600e3) { quickPlace = atWork ? 'work' : 'home'; quickEnergy = 'ok'; } // remembered for 2 hours
    sheet(`<h2>How much time do you have?</h2>
      <div class="chips">${Object.keys(PLACE_LABEL).map(p => `<button class="chip ${quickPlace === p ? 'on' : ''}" data-a="qplace" data-p="${p}" aria-pressed="${quickPlace === p}">${PLACE_LABEL[p]}</button>`).join('')}</div>
      <div class="chips">${[['ok', 'Energy okay'], ['low', 'Low energy']].map(([e, l]) => `<button class="chip ${quickEnergy === e ? 'on' : ''}" data-a="qenergy" data-e="${e}" aria-pressed="${quickEnergy === e}">${l}</button>`).join('')}</div>
      <div class="duo">${[5, 15, 30].map(n => `<button class="btn ${n === 15 ? 'p' : ''}" data-a="qgo" data-n="${n}">${n} min</button>`).join('')}</div>
      <button class="btn g" data-a="close">Close</button>`);
  }
  function quickShow() {
    const left = Math.max(1, Math.round((quick.until - Date.now()) / 60e3));
    const c = quickCandidates(Math.min(left, quick.min), quick.place, quick.energy).filter(p => !quick.seen.includes(p.type + p.id));
    if (!c.length) {
      quick = null;
      sheet(`<h2>Nothing small fits right now.</h2><p class="m">A breather counts too. If something’s on your mind, tap the mic.</p><button class="btn g" data-a="close">Close</button>`);
      return;
    }
    const p = quick.cur = c[0]; quick.seen.push(p.type + p.id);
    const canSwap = quick.swaps < 2 && c.length > 1; // never more than 2 swaps: picking is the hard part
    sheet(`<p class="m small">${quick.energy === 'low' ? 'Low energy is fine. Here’s something tiny.' : `You’ve got about ${left} minutes. Here’s one small thing.`}</p>
      <h2>${esc(p.look ? `Just look at it: ${p.title}` : p.title)}</h2>
      <p class="m small">${esc([p.look ? '2 min, no need to finish' : p.partial ? `Just the first ${left} min` : `${p.min} min`, p.sub].filter(Boolean).join(' · '))}</p>
      <button class="btn p" data-a="qstart">Start</button>
      ${canSwap ? `<button class="btn" data-a="qswap">Something else</button>` : ''}
      <button class="btn g" data-a="close">Not now</button>`);
  }
  function afterQuick() {
    if (!quick) return;
    const left = Math.floor((quick.until - Date.now()) / 60e3);
    if (left < 5) { quick = null; return; }
    quick.min = left; quick.swaps = 0;
    sheet(`<h2>Nice. That counts.</h2><p class="m">About ${left} minutes left. Another small one, or a breather?</p>
      <button class="btn p" data-a="qmore">Another small one</button>
      <button class="btn g" data-a="qend">A breather</button>`);
  }

  function finishStep(t, took) {
    const before = snapshot();
    const s = curStep(t); if (!s) return;
    const from = pct(t);
    s.done = true; s.doneOn = today(); if (took >= 1) s.took = took; t.skips = 0; t.snooze = null;
    countToday().n++;
    save(); render();
    const undo = () => { const b = JSON.parse(before); state.items = b.items; state.today = b.today; save(); render(); };
    if (quick) { toast('Done. That counts.', undo); return; } // "I have some time" shows its own next sheet
    // One calm card, at most 2 choices: keep going on THIS task, or back to the plan. Undo is a small bar, not a button here.
    // It closes by itself after a few seconds if nothing is tapped. Keeping going is a bonus: the roadmap re-spreads the rest.
    const nx = curStep(t), to = pct(t), multi = t.steps.length > 1, d = nx && stepDay(t, nx), after = localStorage.getItem(AFTER_KEY) || 'ask';
    $('#toast').hidden = true;
    if (after === 'back') { toast(multi ? `${t.title}: ${from}% → ${to}%` : 'That counts.'); undoBar(undo); return; } // toast first: it would clear the undo
    if (nx && !nx.wait && after === 'go') { undoBar(undo); openFocus(t); return; }
    pendingUndo = undo; // the card already says it's done: the "Done ✓ · Undo" bar waits until the card closes
    sheet(`<div class="donecard"><div class="ok" aria-hidden="true"></div>
      <h2>${nx || !multi ? esc(s.t) : 'Finish line ✓'}</h2>
      ${multi ? `<p class="m small goal">${esc(t.title)} · ${from}% → ${to}%</p><div aria-hidden="true" class="bar"><span data-w="${from}"></span></div>` : ''}
      <button class="btn p" data-a="close">Nice ✓</button>
      ${nx && !nx.wait ? `<button class="link quiet" data-a="nextnow" data-id="${t.id}">Keep going: ${esc(nx.t)} · ${nx.min} min</button>`
      : nx ? `<p class="m small next">Next: check ${esc(nx.t)} · ${d ? niceDay(d) : 'soon'}</p>` : ''}</div>`); // the reward first, with no new demand; more is a quiet option
    autoClose('.donecard', 6000);
    document.querySelectorAll('#sheet [data-w]').forEach(el => { el.style.width = Math.round(+el.dataset.w) + '%'; setTimeout(() => { el.style.width = to + '%'; }, 60); });
  }


  // ---------- "Help me say it": a fill-in script for calls, emails and texts ----------
  const MYNAME = 'neuroplan.myname';
  let scCall = true;
  function scriptSheet(t) {
    const s = curStep(t); if (!s) return;
    scCall = /\b(call|ring|phone)\b/i.test(s.t);
    const inFocus = !$('#focus').hidden, box = inFocus && $('#fscript'); // over the timer: show it right there, under the clock
    const html = `<div class="script"><h2>${scCall ? 'What to say' : 'What to write'}</h2><p class="m small">Fill in what you know. Skip the rest.</p>
      <label class="field">Your name<input id="scName" maxlength="60" value="${esc(localStorage.getItem(MYNAME) || '')}"></label>
      <label class="field">It’s about<input id="scAbout" maxlength="120" value="${esc(aboutOf(t.title))}"></label>
      <label class="field">Reference or account number (optional)<input id="scRef" maxlength="60"></label>
      <label class="field">What you need<input id="scNeed" maxlength="160" placeholder="to change my address"></label>
      <div id="scSay"></div>
      <button class="btn g" data-a="sccopy">Copy</button>${box ? '' : '<button class="btn p" data-a="close">Okay</button>'}</div>`;
    if (box) { box.innerHTML = html; box.hidden = false; $('#fscriptbtn')?.remove(); } else sheet(html);
    scriptFill();
  }
  // "Sort the bank account" → "my bank account": what you'd really say on the phone.
  const aboutOf = t => { const x = t.replace(/^(sort( out)?|call|ring|phone|email|e-mail|text|message|write to|reply to|pay|renew|fix|book|cancel|change|update|ask( about)?|chase( up)?|check( on)?|get|send|deal with)\s+/i, '');
    return x === t ? t : x.replace(/^(the|a|an)\s+/i, 'my '); };
  function scriptLines() {
    const v = id => ($('#' + id)?.value || '').trim(), name = v('scName'), about = v('scAbout'), ref = v('scRef'), need = v('scNeed').replace(/[.!]+$/, '');
    if (name) localStorage.setItem(MYNAME, name);
    return (scCall
      ? [name ? `Hi, my name is ${name}.` : 'Hi.', about && `I’m calling about ${about}.`, ref && `My reference is ${ref}.`, need && `I’d like ${need}.`, 'What happens next?', 'Thanks. Can I take your name, in case I call back?']
      : ['Hi,', about && `${name ? `My name is ${name}, and I’m` : 'I’m'} writing about ${about}.`, ref && `My reference is ${ref}.`, need && `I’d like ${need}.`, 'Could you tell me what happens next?', name ? `Thank you, ${name}` : 'Thank you']).filter(Boolean);
  }
  function scriptFill() { const el = $('#scSay'); if (el) el.innerHTML = scriptLines().map(l => `<p class="say">${esc(l)}</p>`).join(''); }

  // ---------- can nudges reach you? (Android app) ----------
  // Any Android: notifications, exact timing, battery. A brand's own app-killer is an optional extra.
  let health = null; // { notifications, exact, battery, brand } from native.js
  const nudgeBlocked = () => !!(NATIVE && state.nudges && health && (!health.notifications || !health.exact));
  const BRANDS = { samsung: ['Samsung', 'In Battery, add NeuroPlan to “Never sleeping apps”.'], xiaomi: ['Xiaomi', 'Turn on Autostart for NeuroPlan.'],
    redmi: ['Xiaomi', 'Turn on Autostart for NeuroPlan.'], poco: ['Xiaomi', 'Turn on Autostart for NeuroPlan.'],
    huawei: ['Huawei', 'Switch NeuroPlan to “Manage manually” and allow all three.'], honor: ['Honor', 'Switch NeuroPlan to “Manage manually” and allow all three.'],
    oppo: ['Oppo', 'Allow NeuroPlan to auto-launch.'], realme: ['Realme', 'Allow NeuroPlan to auto-launch.'], oneplus: ['OnePlus', 'Allow NeuroPlan to auto-launch.'],
    vivo: ['Vivo', 'Allow NeuroPlan to run in the background.'] };
  const brandOf = () => Object.keys(BRANDS).find(b => (health?.brand || '').includes(b));
  const BRAND_OK = 'neuroplan.brandok';
  async function checkHealth() {
    const h = await window.NPNative?.health?.().catch(() => null); if (!h) return;
    const was = JSON.stringify(health); health = h; if (JSON.stringify(h) === was) return;
    if (!$('#sheet').hidden && $('#sheet .nudgeset')) nudgeSheet(); else if (view === 'today') render(); // only the page behind; an open sheet stays
  }
  function nudgeSheet(note = '') {
    const h = health; if (!h) { checkHealth().then(() => health && nudgeSheet(note)); return; }
    const b = brandOf(), bOk = localStorage.getItem(BRAND_OK) === '1';
    const rows = [
      [h.notifications && state.nudges, 'Allow notifications', 'So a nudge can show up at all.', 'notes'],
      ...(h.exact ? [] : [[false, 'Allow nudges on time', 'Otherwise they can come late.', 'exact']]),
      [h.battery, 'Let NeuroPlan run in the background', 'Some phones hold nudges back for hours to save battery. NeuroPlan uses almost none.', 'battery'],
      ...(b ? [[bOk, `Extra for ${BRANDS[b][0]} phones`, BRANDS[b][1], 'brand']] : []),
    ];
    const left = rows.filter(r => !r[0]).length;
    sheet(`<div class="nudgeset"><h2>${left ? 'Make sure nudges reach you' : 'All set ✓'}</h2>
      <p class="m small">${note || (left ? `${left} quick switch${left === 1 ? '' : 'es'}. Each one opens the right place; come back here after.` : 'Your phone will let nudges through.')}</p>
      ${rows.map(([ok, t, sub, w], i) => `<div class="tick ${ok ? 'done' : ''}"><span class="ring">${ok ? '✓' : i + 1}</span><div><b>${t}</b><small>${sub}</small></div>
        ${ok ? '' : `<button class="btn sm" data-a="nfix" data-w="${w}">${w === 'brand' ? 'Open' : 'Allow'}</button>`}</div>
        ${w === 'brand' && !ok ? `<button class="link inline" data-a="nbrandok">I’ve done that</button>` : ''}`).join('')}
      ${state.nudges && h.notifications ? `<button class="btn g" data-a="ntest">Send a test nudge</button>` : ''}
      <button class="btn ${left ? 'g' : 'p'}" data-a="close">${left ? 'Later' : 'Done'}</button></div>`);
  }
  // Turning nudges on: ask for notifications, then show the setup only if something still blocks them.
  async function nudgesOn() {
    if (!(await window.NPNative.turnOn())) { toast('Notifications are off for NeuroPlan. You can allow them in your phone’s settings.'); return false; }
    state.nudges = true; state.calDay = today(); save(); closeSheet(); render();
    await checkHealth();
    if (health && (!health.battery || !health.exact || (brandOf() && localStorage.getItem(BRAND_OK) !== '1'))) nudgeSheet('Nudges are on. A quick check so your phone doesn’t hold them back.');
    else toast('Nudges are on. One calm buzz each morning, plus times you set.');
    return true;
  }

  // Shared from another app (Share → NeuroPlan). A link becomes a small "look at it" to-do; text is sorted like a capture.
  function shared(text, subject) {
    const url = (text.match(/https?:\/\/[^\s<>"']+/) || [])[0];
    if (url) {
      let name = (subject || text.replace(url, '')).replace(/\s+/g, ' ').trim();
      if (!name) try { name = new URL(url).hostname.replace(/^www\./, ''); } catch { name = 'a link'; }
      const it = newItem({ kind: 'todo', title: `Look at: ${name}`.slice(0, 120), steps: [{ t: 'Open the link and have a look', min: 5 }] });
      it.link = url.slice(0, 500); commitQuick([it]); return;
    }
    const t = text.trim(); if (!t) return;
    freshDraft();
    if (!state.draft.trim() && shortThing(t)) { state.draft = t; save(); sortDump(); return; }
    setDraft(joinText(state.draft, t)); go('dump/type'); toast('Got it. Tap Sort when you’re ready.');
  }
  const linkBtn = u => `<a class="btn g" href="${esc(u)}" target="_blank" rel="noopener noreferrer">Open the link</a>`;

  // Change what kind of thing something is, after saving it.
  const kindChips = it => `<p class="m small">Wrong kind? Change it to:</p><div class="chips">${['todo', 'habit', 'chore', 'event', 'park'].filter(k => k !== it.kind)
    .map(k => `<button class="chip" data-a="rekind" data-k="${k}" data-id="${it.id}"><i class="kdot k-${k}"></i>${KINDS[k].one}</button>`).join('')}</div>`;
  function fixSheet(i) {
    const it = state.pending[i];
    sheet(`<h2>${esc(it.title)}</h2><p class="m small">What kind of thing is this?</p>
      <div class="chips">${ORDER.map(k => `<button class="chip ${it.kind === k ? 'on' : ''}" data-a="setkind" data-i="${i}" data-k="${k}"><i class="kdot k-${k}"></i>${KINDS[k].one}</button>`).join('')}</div>
      <label class="field">Name<input value="${esc(it.title)}" data-change="rename" data-i="${i}" maxlength="120"></label>
      <button class="btn danger" data-a="drop" data-i="${i}">Remove it</button>
      <button class="btn g" data-a="close">Close</button>`);
  }

  // ---------- reminders: preview the day, set hours ----------
  function dayLine() {
    const D = state.day, w = D.workDays.join(',');
    const days = w === '1,2,3,4,5' ? 'Mon–Fri' : !D.workDays.length ? 'no work days' : [1, 2, 3, 4, 5, 6, 0].filter(d => D.workDays.includes(d)).map(d => WD[d]).join(' ');
    return `Awake ${niceTime(D.start)}–${niceTime(D.end)} · work ${niceTime(D.workStart)}–${niceTime(D.workEnd)}, ${days}${D.lunchStart ? ` · lunch ${niceTime(D.lunchStart)}` : ''}`;
  }
  function planSheet() {
    if (!state.day.set) return daySheet(true);
    const { plan, left } = planDay(today());
    const rows = plan.map(p => `<div class="prow"><span class="ptime">${niceTime(toHM(p.at))}</span><div><b>${esc(p.title)}</b>
      <small>${esc([`${p.min} min`, p.note].filter(Boolean).join(' · '))}</small></div></div>`).join('');
    sheet(`<h2>${plan.length ? 'Your nudges for today' : 'Nothing to nudge about today'}</h2>
      ${plan.length ? `<p class="m small">${NATIVE && state.nudges ? 'Your phone buzzes once in the morning, and at times you set yourself. The rest waits quietly here.' : 'Your phone buzzes at each time.'}</p><div class="plan">${rows}</div>` : `<p class="m small">Nothing is due, or there’s no free time left today.</p>`}
      ${left.length ? `<p class="m small">${left.length} more didn’t fit. That’s fine, they’ll wait.</p>` : ''}
      ${!NATIVE && !state.loopAdded ? `<p class="m small">Also adds a daily ${niceTime(state.day.start)} nudge to set the next day’s reminders.</p>` : ''}
      ${NATIVE ? (state.nudges ? '' : `<button class="btn p" data-a="remind">Turn on nudges</button><p class="m small">Every day, from now on. One calm buzz each morning, plus the times you set. Never a repeat.</p>`)
        : plan.length || !state.loopAdded ? `${state.calDay === today() ? `<button class="btn" data-a="remind">Add again (only if things changed)</button>` : `<button class="btn p" data-a="remind">Add to my calendar</button>`}` : ''}
      <button class="link quiet" data-a="day">${esc(dayLine())} · change</button>
      <button class="btn g" data-a="close">Close</button>`);
  }
  function daySheet(thenPlan) {
    const D = state.day;
    sheet(`<h2>When are you busy?</h2><p class="m small">So reminders land in your free time. Change it any time in Settings.</p>
      <div class="two"><label class="field">Day starts<input type="time" id="dStart" value="${D.start}"></label><label class="field">Day ends<input type="time" id="dEnd" value="${D.end}"></label></div>
      <div class="two"><label class="field">Work starts<input type="time" id="wStart" value="${D.workStart}"></label><label class="field">Work ends<input type="time" id="wEnd" value="${D.workEnd}"></label></div>
      <div class="two"><label class="field">Lunch break<input type="time" id="lStart" value="${D.lunchStart}"></label><label class="field">until<input type="time" id="lEnd" value="${D.lunchEnd}"></label></div>
      <p class="m small">Lunch on work days can hold one quick call or email. Clear it if you’d rather not.</p>
      <p class="small"><b>Work days</b></p>
      <div class="chips">${[1, 2, 3, 4, 5, 6, 0].map(d => `<button class="chip ${D.workDays.includes(d) ? 'on' : ''}" data-a="wday" data-d="${d}" aria-pressed="${D.workDays.includes(d)}">${WD[d]}</button>`).join('')}</div>
      <button class="btn p" data-a="daysave" data-then="${thenPlan ? '1' : ''}">Looks right</button>
      <button class="btn g" data-a="close">Close</button>`);
  }

  function itemSheet(it) {
    let body = `<h2>${esc(it.title)}</h2><p class="m small">${esc(itemHint(it))}</p>`;
    if (it.kind === 'habit') body += `<button class="btn p" data-a="habit" data-id="${it.id}">${it.log?.[today()] ? 'Mark as not done today' : 'Done today'}</button>
      <label class="field">Fixed time (optional)<input type="time" value="${it.time || ''}" data-change="habit-time" data-id="${it.id}"></label>`;
    if (it.kind === 'chore') body += `<button class="btn p" data-a="chore" data-id="${it.id}">${it.last === today() ? 'Mark as not done' : 'Done today'}</button>`;
    if (it.kind === 'event') body += `<div class="two"><label class="field">Day<input type="date" value="${it.date || ''}" data-change="field" data-f="date" data-id="${it.id}"></label>
      <label class="field">Time<input type="time" value="${it.time || ''}" data-change="field" data-f="time" data-id="${it.id}"></label></div>
      <button class="btn p" data-a="ics" data-id="${it.id}" ${it.date ? '' : 'disabled'}>Add to my calendar</button>`;
    if (it.kind === 'chore') body += `<label class="field">Every how many days?<input type="number" min="1" max="365" value="${it.every}" data-change="field" data-f="every" data-id="${it.id}"></label>`;
    if (it.kind === 'park') body += `<button class="btn" data-a="unpark" data-id="${it.id}">Make it a to-do</button>`;
    if (it.kind !== 'park') body += kindChips(it);
    body += `<label class="field">Name<input value="${esc(it.title)}" maxlength="120" data-change="field" data-f="title" data-id="${it.id}"></label>
      <button class="btn danger" data-a="del" data-id="${it.id}">Remove</button><button class="btn g" data-a="close">Close</button>`;
    sheet(body);
  }
  // Edit a plan's steps: change the words or minutes, clear one to remove it, or add one. Done steps stay as they are.
  function stepsSheet(t) {
    const row = (i, s) => `<div class="steprow"><input class="step-t" data-si="${i}" maxlength="160" value="${esc(s?.t || '')}" ${s ? '' : 'placeholder="Add a step"'} aria-label="Step">
      <input class="step-m" data-si="${i}" type="number" min="1" max="120" value="${s ? (s.wait ? '' : s.min) : 10}" ${s?.wait ? 'disabled' : ''} aria-label="Minutes"></div>`;
    sheet(`<h2>Edit steps</h2><p class="m small">Words and minutes. Clear a step to remove it.</p>
      ${t.steps.map((s, i) => s.done ? '' : row(i, s)).join('')}${row('new')}
      <button class="btn p" data-a="stepsave" data-id="${t.id}">Save</button><button class="btn g" data-a="close">Cancel</button>`);
  }

  // ---------- sorting: AI first, offline fallback ----------
  // Offline guess of where something can be done (the AI does this better when it's on).
  function guessWhere(text) {
    const s = String(text || '').toLowerCase();
    if (/\b(call|ring|phone|text|whatsapp|voicemail|reply|message|msg)\b/.test(s)) return 'phone';
    if (/\b(email|e-mail|online|website|web|form|apply|pay|order|book|laptop|computer|download|upload|print)\b/.test(s)) return 'computer';
    if (/\b(buy|shop|shopping|pick up|collect|drop off|post office|pharmacy|chemist|supermarket|return|go to|visit|errand)\b/.test(s)) return 'out';
    if (/\b(clean|tidy|laundry|dishes|cook|garden|fix|sort out|wash|hoover|vacuum|find|look for|bins?|bedsheets)\b/.test(s)) return 'home';
    return 'any';
  }
  function newItem(o) {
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
  const convert = (it, kind) => newItem({ kind, title: it.title, due: it.due, date: it.date, time: it.time, note: it.note });

  // ---------- the fast lane: one short thing, saved straight away ----------
  // "add milk and eggs to groceries", "remind me to reply to Sam at 6", "remind me to call the bank tomorrow".
  // Returns item specs, or null if it isn't one of these (then the normal sorting runs).
  const LIST_ALIAS = { groceries: 'Groceries', grocery: 'Groceries', shopping: 'Groceries', 'food shopping': 'Groceries', food: 'Groceries', supermarket: 'Groceries', shop: 'Groceries' };
  function listTitle(raw) {
    const n = raw.toLowerCase().replace(/\b(my|the|our|a|list)\b/g, ' ').replace(/\s+/g, ' ').trim();
    const have = state.items.find(i => i.kind === 'list' && i.title.toLowerCase() === n);
    return have ? have.title : LIST_ALIAS[n] || (n ? cap1(n) : 'Groceries');
  }
  const splitList = s => s.split(/\s*(?:,|\band\b|\bplus\b|&)\s*/i).map(x => x.replace(/^(some|a|an|more)\s+/i, '').replace(/[.!]+$/, '').trim()).filter(Boolean);
  // Pulls "at 6", "tomorrow", "in 20 minutes", "tonight" out of a sentence.
  function parseWhen(text) {
    let s = ' ' + text + ' ', date = null, time = null;
    const cut = re => { const m = s.match(re); if (m) s = s.replace(m[0], ' '); return m; };
    const rel = cut(/\s(?:in)\s+(an?|half an?|\d+)\s+(min(?:ute)?s?|hours?|hrs?)\b/i);
    if (rel) {
      const n = /half/i.test(rel[1]) ? 0.5 : /^an?$/i.test(rel[1]) ? 1 : +rel[1], mins = /^h/i.test(rel[2]) ? n * 60 : n;
      const d = new Date(Date.now() + Math.round(mins) * 60e3); date = dayKey(d); time = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
    }
    const dm = cut(/\s(?:on\s+)?(today|tonight|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i);
    if (dm && !date) {
      const w = dm[1].toLowerCase();
      if (w === 'today' || w === 'tonight') date = today(); else if (w === 'tomorrow') date = addDays(today(), 1);
      else { const t = WDL.map(x => x.toLowerCase()).indexOf(w); date = addDays(today(), (t - new Date().getDay() + 7) % 7 || 7); }
      if (w === 'tonight') time = '20:00';
    }
    if (!date) { const md = monthDay(s); if (md) { date = md.k; s = s.replace(md.words, ' ').replace(/\s(by|on|before|due)\s+(?=\s|$)/i, ' '); } } // "by the 20th"
    const part = cut(/\s(?:this |in the |tomorrow )?(morning|afternoon|evening)\b/i);
    const tm = cut(/\s(?:at\s+)?(\d{1,2})(?::|\.)?(\d{2})?\s*(am|pm|a\.m\.|p\.m\.)(?=\s)|\sat\s+(\d{1,2})(?::|\.)?(\d{2})?\b|\sat\s+(noon|midday)\b/i);
    if (tm && !rel) {
      if (tm[6]) time = '12:00';
      else {
        let h = +(tm[1] || tm[4]), m = +(tm[2] || tm[5] || 0); const ap = (tm[3] || '').replace(/\./g, '').toLowerCase();
        if (ap === 'pm' && h < 12) h += 12; if (ap === 'am' && h === 12) h = 0;
        if (!ap && (h >= 1 && h <= 7 || (part && /afternoon|evening/i.test(part[1]) && h < 12))) h += 12;
        time = `${pad(Math.min(23, h))}:${pad(Math.min(59, m))}`;
      }
    } else if (part && !time) time = { morning: '09:00', afternoon: '15:00', evening: '19:00' }[part[1].toLowerCase()];
    if (time && !date) date = toMin(time) > nowMin() ? today() : addDays(today(), 1); // "at 6" already gone: tomorrow
    const rest = s.replace(/\s{2,}/g, ' ').replace(/\s+(on|at|by|for)\s*$/i, '').trim();
    return { date, time, rest };
  }
  function quickParse(text) {
    const t = text.trim().replace(/[.!]+$/, '');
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

  // "the 20th", "20th", "20 Dec", "December 20": the next such day, as YYYY-MM-DD (plus the words matched).
  const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const MON = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
  const MDATE = new RegExp(`\\b(?:the\\s+)?(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MON}\\b|\\b${MON}\\s+(?:the\\s+)?(\\d{1,2})(?:st|nd|rd|th)?\\b|\\b(?:the\\s+)?(\\d{1,2})(?:st|nd|rd|th)\\b`, 'i');
  function monthDay(text) {
    const m = String(text).match(MDATE); if (!m) return null;
    const d = +(m[1] || m[4] || m[5]), mon = m[2] || m[3];
    if (!d || d > 31) return null;
    const now = parseDay(today()); let y = now.getFullYear(), mo = mon ? MONTHS.indexOf(mon.slice(0, 3).toLowerCase()) : now.getMonth();
    const key = () => `${y}-${pad(mo + 1)}-${pad(d)}`;
    if (key() < today()) { if (mon) y++; else if (++mo > 11) { mo = 0; y++; } } // already gone: next month / next year
    return isDay(key()) ? { k: key(), words: m[0] } : null;
  }
  const WEEKDAY_RE = /\b(?:on\s+)?(today|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i;
  const dayFromWord = w => { w = w.toLowerCase(); if (w === 'today') return today(); if (w === 'tomorrow') return addDays(today(), 1); const t = WDL.map(x => x.toLowerCase()).indexOf(w); return addDays(today(), (t - new Date().getDay() + 7) % 7 || 7); };
  // Take "due Friday", "by the 20th", "on Tuesday" out of a title.
  const dropDate = (r, words) => {
    if (words) r = r.replace(new RegExp(`\\s*\\b(?:due|by|before|on|for|deadline(?: is)?)?\\s*(?:on\\s+)?${words.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i'), ' ');
    return r.replace(/\s*\b(?:due|by|before|deadline(?: is)?)?\s*(?:on\s+)?(?:this\s+|next\s+)?(today|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i, ' ').replace(/\s+(due|by|before)\s*$/i, '').replace(/\s+(is|are|was)\s*$/i, '').replace(/^(the|my)\s+/i, '').replace(/\s{2,}/g, ' ').trim();
  };
  // Feelings and things that already happened aren't tasks: "I overslept again", "I'm so tired".
  const FEEL = /^(i\s*'?m\s+(so\s+|really\s+|always\s+|just\s+)?(tired|exhausted|stressed|anxious|overwhelmed|sad|behind|useless|bored|lost|stuck|annoyed|frustrated|fed up)|i\s+(overslept|keep|always|never|didn'?t|can'?t|couldn'?t|hate|missed|messed|feel|felt|was|slept|woke)\b|ugh\b|feeling\b|so tired\b)/i;
  const WANTS = /\b(need|have|got|should|must|want|gotta|has)\s+to\b|\bforgot to\b/i;
  const CHORE_RE = /\b(laundry|dishes|wash(ing)? up|hoover|vacuum|tidy|clean|bins?|rubbish|trash|bedsheets|sheets|food shop|iron(ing)?|water the plants)\b/;
  const FOOD = /^(bread|milk|eggs?|butter|cheese|rice|pasta|coffee|tea|sugar|flour|bananas?|apples?|oranges?|fruit|veg|vegetables|chicken|meat|fish|yogh?urt|cereal|juice|water|onions?|potato(es)?|tomato(es)?|toilet (roll|paper)|bin bags|shampoo|soap|toothpaste|nappies|oat milk|beans|crisps|biscuits)$/i;
  const VERB_START = /^(i|we|you|he|she|they|it|then|also|so|ok|okay|need|have|call|ring|phone|email|book|pay|buy|get|go|do|make|send|text|fix|clean|finish|start|write|check|cancel|renew|apply|pick|take|put|sort|find|read|reply|order|wash|tidy|remember|don'?t|meet|see|visit|return|post|print|ask|tell|grab|look|work|study|learn)\b/i;
  // A short noun after "and" ("bread and milk") belongs with what came before it.
  const nounish = b => b.split(/\s+/).length <= 3 && !VERB_START.test(b) && !/\d/.test(b) && !WEEKDAY_RE.test(b) && !CHORE_RE.test(b.toLowerCase());

  function offlineSort(text) {
    // Speech comes without punctuation, so for talked text also split on "and / then".
    const spoken = (text.match(/[,.;!?\n]/g) || []).length < text.split(/\s+/).length / 12;
    const FILL = /^(ok(ay)? so|ok(ay)?|so|um+|uh+|well|and|oh|also|i (really )?(need|have|want|should|must) to|i('ve| have) got to|remember to|don'?t forget to|need to|gotta)(\s+|$)/i;
    const strip = s => { let p; do { p = s; s = s.replace(FILL, '').trim(); } while (s !== p); return s.replace(/\s+(someday|some day|one day)$/i, ''); };
    const parts = [];
    for (const c of text.replace(/\b(oh and|and also|also|plus)\b/gi, ',').split(/[\n,;.!?]+/)) {
      const bits = (spoken ? c.split(/\b(?:and|then)\b/i) : c.split(/\band\b(?= i\b)/i)).map(b => b.trim()).filter(Boolean);
      bits.forEach((b, i) => {
        const prev = parts[parts.length - 1];
        if (i > 0 && prev && nounish(b) && (nounish(prev) || /^(buy|get|grab|pick up)\s+\S+(\s+\S+){0,3}$/i.test(strip(prev)))) parts[parts.length - 1] = `${prev} and ${b}`;
        else parts.push(b);
      });
    }
    const out = [];
    for (const raw of parts.filter(s => s.length > 2)) {
      const q = quickParse(raw); if (q) { out.push(...q); continue; }
      const s = raw.toLowerCase(); let title = cap1(strip(raw));
      if (!title) continue;
      const plain = raw.trim().replace(/^(ok(ay)? so|so|um+|uh+|well|and|oh)\s+/i, '');
      // "I forgot to pay rent" is a to-do: pay rent.
      const forgot = plain.match(/^i\s+(?:forgot to|keep forgetting to|still haven'?t|haven'?t)\s+(.+?)(?:\s+yet)?$/i);
      if (forgot) { out.push({ kind: 'todo', title: cap1(forgot[1]) }); continue; }
      const dayM = s.match(WEEKDAY_RE), md = dayM ? null : monthDay(raw);
      const timeM = s.match(/\b(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b|\bat\s+(\d{1,2})(?::(\d{2}))?\b/);
      const date = dayM ? dayFromWord(dayM[1]) : md ? md.k : null;
      // Feelings get written down (so they're out of your head), not turned into tasks.
      if (FEEL.test(plain) && !WANTS.test(plain) && !date && !timeM) { out.push({ kind: 'park', title: cap1(plain), worry: true }); continue; }
      let clock = null;
      if (timeM) {
        let h = +(timeM[1] || timeM[4]), m = +(timeM[2] || timeM[5] || 0); const ap = timeM[3];
        if (ap === 'pm' && h < 12) h += 12; if (ap === 'am' && h === 12) h = 0; if (!ap && h >= 1 && h <= 7) h += 12;
        clock = `${pad(Math.min(23, h))}:${pad(Math.min(59, m))}`;
      }
      const noTime = r => r.replace(/\b(at\s+)?\d{1,2}(:\d{2})?\s*(am|pm)?\b/i, '');
      const isHabit = /\b(every ?day|daily|each day|every (morning|night|evening|week)|more often|regularly|habit|gym|exercise|work ?out|run(ning)?|walk|stretch|meditat|pray|read)\b/.test(s);
      const worry = /\b(worried|worry|stressed|anxious|nervous|scared)\b/.test(s);
      const shop = strip(raw).replace(/^(buy|get|grab|pick up)\s+/i, ''), food = splitList(shop);
      if (timeM && !isHabit && (dayM || md || /appointment|dentist|doctor|meeting|interview|call with|dinner|class/.test(s))) {
        title = cap1(strip(noTime(dropDate(raw, md?.words)))) || 'Appointment';
        out.push({ kind: 'event', title, date: date || today(), time: clock });
      } else if (worry && (date || /\b(due|deadline|by)\b/.test(s))) {
        // A worry with a deadline hides a real to-do: "stressed about the tax return due Friday".
        title = cap1(strip(dropDate(raw, md?.words)).replace(/^(i\s*'?m\s+)?(really\s+|so\s+|a bit\s+)?(worried|stressed|anxious|nervous|scared)\s+(about|that|of)\s+(my\s+|the\s+)?/i, '').replace(/\s+(is|are)$/i, ''));
        out.push({ kind: 'todo', title: title || cap1(strip(raw)), due: date });
      } else if (/\b(maybe|someday|some day|one day|idea|worried|worry|stressed|anxious|nervous|scared)\b/.test(s)) {
        out.push({ kind: 'park', title: title.replace(/^(maybe|someday)\s+/i, ''), worry });
      } else if (food.length && food.every(x => FOOD.test(x))) {
        out.push({ kind: 'list', title: listTitle('groceries'), items: food }); // "bread and milk" goes on the shopping list
      } else if (CHORE_RE.test(s)) {
        const every = /dish|wash(ing)? up/.test(s) ? 1 : /laundry/.test(s) ? 5 : /sheet/.test(s) ? 14 : 7;
        out.push({ kind: 'chore', title: title.replace(/\s+is piling up|\s+piling up/i, ''), every, enough: /laundry/.test(s) ? '1 load' : '10 minutes' });
      } else if (isHabit) {
        const t = clock ? cap1(strip(noTime(raw)).replace(/\s{2,}/g, ' ').trim()) : title;
        out.push({ kind: 'habit', title: t.replace(/\s+(more( often)?|every ?day|daily|properly|regularly)\b/gi, ''), tiny: 'just 2 minutes', time: clock });
      } else {
        out.push({ kind: 'todo', title: date ? cap1(strip(dropDate(raw, md?.words))) || title : title, due: date });
      }
    }
    return out.map(newItem);
  }

  // ---------- AI ----------
  const SONNET = 'claude-sonnet-5-5', HAIKU = 'claude-haiku-5-5';
  const PRICE = { [SONNET]: [2, 10], [HAIKU]: [0.1, 0.5] }; // USD per million tokens (estimate)
  const aiOn = () => !!(state.ai.enabled && state.ai.key);
  const aiCost = () => (state.ai.cost || 0);
  const nullable = t => ({ anyOf: [{ type: t }, { type: 'null' }] });

  const SORT_SCHEMA = {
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

  function sortSystem() {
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

  async function aiRequest({ model, effort, maxTokens, schema, system, user }) {
    const body = { model, max_tokens: maxTokens, system, messages: [{ role: 'user', content: user }], output_config: { effort, format: { type: 'json_schema', schema } } };
    const headers = { 'content-type': 'application/json', 'x-api-key': state.ai.key, 'anthropic-version': '2026-10-21', 'anthropic-dangerous-direct-browser-access': 'true' };
    let res;
    try { res = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers, body: JSON.stringify(body) }); }
    catch { throw new Error('Couldn’t reach the AI, so I sorted it offline.'); }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (res.status === 401) throw new Error('Your API key didn’t work (check Settings), so I sorted it offline.');
      if (res.status === 429) throw new Error('The AI is busy or your credit ran out, so I sorted it offline.');
      throw new Error('The AI had a problem, so I sorted it offline.');
    }
    const u = data.usage || {}, p = PRICE[model] || PRICE[SONNET];
    const inT = (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0), outT = u.output_tokens || 0;
    state.ai.inTok += inT; state.ai.outTok += outT; state.ai.cost = (state.ai.cost || 0) + (inT * p[0] + outT * p[1]) / 1e6; save();
    if (data.stop_reason === 'refusal' || data.stop_reason === 'max_tokens') throw new Error('The AI couldn’t finish, so I sorted it offline.');
    const block = (data.content || []).find(c => c.type === 'text');
    try { return JSON.parse(block.text); } catch { throw new Error('The AI’s answer was garbled, so I sorted it offline.'); }
  }

  // Never trust model output blindly: clamp numbers, check dates, drop empties.
  function cleanSorted(o) {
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

  async function sortDump() {
    const text = state.draft.trim();
    if (!text) { toast('Say or type something first.'); return; }
    state.pendingNote = '';
    const q = quickParse(text);
    if (q) { commitQuick(q.map(newItem)); return; }
    if (aiOn()) {
      go('thinking');
      try {
        const o = await aiRequest({ model: SONNET, effort: 'medium', maxTokens: 8000, schema: SORT_SCHEMA, system: sortSystem(), user: text.slice(0, 8000) });
        state.pending = cleanSorted(o);
      } catch (e) {
        state.pending = offlineSort(text); state.pendingNote = 'sorted offline'; toast(e.message);
      }
    } else {
      state.pending = offlineSort(text); state.pendingNote = '';
    }
    if (state.pending.length === 1 && state.pendingNote !== 'sorted offline') { const one = state.pending; state.pending = null; commitQuick(one); return; }
    save(); location.replace('#review');
  }

  // Save new things, merging list items into a list that already exists. Returns what was really added.
  function addItems(items) {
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
  const joinAnd = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
  // One short thing: no review screen, just a line saying where it went (with Undo).
  // "Handled": say exactly when something comes back, so the brain can let go of it.
  function whenBack(it) {
    const k0 = today(), when = (k, m) => `${niceDay(k)} at ${niceTime(toHM(m))}`;
    if (it.kind === 'todo' && it.time) return { at: `${niceDay(it.date)} at ${niceTime(it.time)}` };
    if (it.kind === 'todo' && curStep(it)) { // same day the roadmap uses, so "today" always means today
      const d = stepDay(it, curStep(it)); if (d) return { at: d === k0 ? 'on Today now' : `on Today ${niceDay(d)}`, step: curStep(it).t, fixed: false };
    }
    if (it.kind === 'todo' || it.kind === 'habit' || it.kind === 'chore') {
      const skip = new Set(); // assume what's planned for earlier days gets done
      for (let n = 0; n < 14; n++) {
        const k = addDays(k0, n), plan = planDay(k, skip).plan, p = plan.find(x => x.id === it.id);
        if (p) return { at: p.fixed ? when(k, p.at) : k === k0 ? 'on Today now' : `on Today ${niceDay(k)}`, step: p.title, fixed: !!p.fixed }; // planned slots don't buzz: promise the day, not a time
        plan.forEach(x => { if (x.kind === 'todo') skip.add(x.id); });
      }
    }
    return null;
  }
  function handledMsg(it) {
    const w = whenBack(it);
    if (it.kind === 'list') return `Added ${joinAnd(it.items.map(x => x.t.toLowerCase()))} to ${it.title}. It’s there when you’re out.`;
    const buzz = NATIVE && state.nudges && !nudgeBlocked(); // only promise a reminder when one will really fire
    if (it.kind === 'todo' && it.time) return buzz ? `Handled ✓ I’ll remind you ${w.at}: ${it.title}.` : `Handled ✓ ${it.title}: on Today${it.date === today() ? '' : ` ${niceDay(it.date)}`} at ${niceTime(it.time)}.${NATIVE ? ' Turn on nudges if you want a buzz.' : ' Add it to your calendar if you want a buzz.'}`;
    if (it.kind === 'todo') {
      const first = curStep(it)?.t, f = roadmap().finish[it.id];
      if (it.steps.length > 1 && f) return `Handled ✓ ${it.title}: ${it.steps.length} small pieces, spread out, ${it.due && f <= it.due ? `on track for ${niceDay(it.due)}` : `done by ${niceDay(f)}`}. First: ${first} (${pieceMin(curStep(it))} min)${w ? `, ${w.at}` : ''}.`;
      if (w) return `Handled ✓ ${w.fixed ? `Back ${w.at}` : cap1(w.at)}. First step ready: ${w.step}.`;
      return `Handled ✓ ${it.date ? `Saved for ${niceDay(it.date)}` : 'Saved'}. First step ready: ${first || it.title}.`;
    }
    if (it.kind === 'event') return `Handled ✓ ${it.title}${it.date ? `, ${niceDay(it.date)}` : ''}${it.time ? ` at ${niceTime(it.time)}` : ''}.${buzz ? ' I’ll remind you an hour before.' : NATIVE ? ' Turn on nudges for a reminder.' : ' Tap it in Plans to add it to your calendar.'}`;
    if (it.kind === 'habit') return `Handled ✓ New habit: ${it.title}. ${w ? `First one ${w.at}.` : 'It shows on Today when it’s due.'} The tiny version counts.`;
    if (it.kind === 'chore') return `Handled ✓ Chore: ${it.title}. ${w ? `First go ${w.at}.` : 'It shows on Today when it’s due.'}`;
    return `Parked: ${it.title}. It waits here until you want it.`;
  }
  function commitQuick(items) {
    const before = snapshot();
    const added = addItems(items);
    state.pending = null; state.draft = ''; state.draftAt = 0; save();
    location.replace('#today');
    const it = added[0];
    if (!it) { toast('You already have that.'); return; }
    undoable(handledMsg(it), before, it.kind === 'todo' && it.steps.length > 1 ? `<button data-a="go" data-v="p/${it.id}">Change</button>` : '');
  }

  // "Not now" three times: ask the AI (Haiku) to make the step smaller.
  const SMALL_SCHEMA = { type: 'object', additionalProperties: false, required: ['steps'], properties: { steps: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['t', 'min'], properties: { t: { type: 'string' }, min: { type: 'integer' } } } } } };
  const LOOK = 'Just open or look at it: ';
  const TALKY = /\b(call|ring|phone|email|e-mail|message|text|write to|reply)\b/i; // steps where a little script helps
  async function makeSmaller(t) {
    const s = curStep(t); if (!s) return;
    let parts = null;
    if (aiOn()) {
      toast('Making it smaller…');
      try {
        const o = await aiRequest({ model: HAIKU, effort: 'low', maxTokens: 1500, schema: SMALL_SCHEMA,
          system: 'Someone with ADHD keeps putting off this step. Split it into 2 to 4 much smaller physical steps, each starting with a verb. The first must take 2 minutes and need no decisions. min is minutes (2 to 20). Do not invent facts.',
          user: `Project: ${t.title}\nStep they keep avoiding: ${s.t}` });
        parts = (o.steps || []).map(x => ({ t: String(x.t || '').trim().slice(0, 160), min: Math.max(2, Math.min(20, Math.round(+x.min) || 5)), wait: 0, done: false, where: s.where || 'any' })).filter(x => x.t).slice(0, 4);
      } catch (e) { toast(e.message.replace(', so I sorted it offline', '')); }
    }
    const i = t.steps.indexOf(s);
    if (i < 0 || !state.items.includes(t)) return; // it changed while we waited
    if (!parts?.length) {
      if (s.t.startsWith(LOOK)) { // already the tiniest version: don't nest it again
        s.min = 2; t.skips = 0; t.snooze = null; save(); render();
        toast('Just 2 minutes. Looking at it counts.'); return;
      }
      parts = [{ t: LOOK + s.t, min: 2, wait: 0, done: false, where: s.where || 'any' }, { ...s, done: false }];
    }
    t.steps.splice(i, 1, ...parts); t.skips = 0; t.snooze = null; save(); render();
    toast('Made it smaller.');
  }

  // ---------- calendar file ----------
  // One calendar file holding any number of events, each with an alarm.
  // ev: { uid, date, time (or null = all day), min, title, desc?, alarm (minutes before), rrule? }
  const appUrl = () => location.href.split('#')[0];
  function buildIcs(evs) {
    const f = d => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
    const utc = d => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, ''); // DTSTAMP must be UTC
    const txt = s => String(s).replace(/[\\;,]/g, c => '\\' + c).replace(/\n/g, '\\n');
    // Long lines must be folded (continuation lines start with a space).
    const fold = l => { const cp = [...l], out = []; for (let i = 0; i < cp.length; i += 60) out.push((i ? ' ' : '') + cp.slice(i, i + 60).join('')); return out.join('\r\n'); };
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//NeuroPlan//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
    for (const e of evs) {
      const st = parseDay(e.date);
      if (e.time) { const [h, m] = e.time.split(':').map(Number); st.setHours(h, m); }
      const en = new Date(st.getTime() + (e.min || 60) * 60e3);
      lines.push('BEGIN:VEVENT', `UID:${e.uid}@neuroplan`, `DTSTAMP:${utc(new Date())}`,
        e.time ? `DTSTART:${f(st)}` : `DTSTART;VALUE=DATE:${e.date.replace(/-/g, '')}`, e.time ? `DTEND:${f(en)}` : '',
        e.rrule ? `RRULE:${e.rrule}` : '', `SUMMARY:${txt(e.title)}`, e.desc ? `DESCRIPTION:${txt(e.desc)}` : '', `URL:${appUrl()}`,
        'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${txt(e.title)}`, `TRIGGER:${e.alarm ? `-PT${e.alarm}M` : 'PT0M'}`, 'END:VALARM',
        ...(e.again ? ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${txt('Still a good time? ' + e.title)}`, `TRIGGER:PT${e.again}M`, 'END:VALARM'] : []), 'END:VEVENT');
    }
    lines.push('END:VCALENDAR');
    return new Blob([lines.filter(Boolean).map(fold).join('\r\n')], { type: 'text/calendar' });
  }
  function ics(e) {
    if (NATIVE) { if (state.nudges) toast('I’ll nudge you an hour before.'); else { closeSheet(); planSheet(); } return; }
    download(buildIcs([{ uid: e.id, date: e.date, time: e.time, min: e.dur || 60, title: e.title, alarm: 60 }]),
      `${e.title.replace(/[^\w]+/g, '-').slice(0, 40) || 'event'}.ics`);
  }
  // The morning nudge that makes the whole thing a habit: every day at day start, "Set today's reminders".
  const loopEvent = () => ({ uid: 'plan-my-day', date: addDays(today(), 1), time: state.day.start, min: 5, rrule: 'FREQ=DAILY',
    title: 'Morning. Set today’s reminders', desc: `Open NeuroPlan and tap “Remind me today”. It takes 10 seconds.\n${appUrl()}#today`, alarm: 0 });
  // Calm-coach event text: what to do, how long, permission to stop, why it matters, a way back to the app.
  function eventText(p) {
    const lines = [
      p.kind === 'habit' ? `${p.note || 'The tiny version counts.'}` : p.kind === 'chore' ? `${p.note}.` : `Just ${p.min} minutes. You can stop after.`,
      p.why ? `Why: ${p.why}` : '',
      p.kind === 'todo' && p.note ? `Part of: ${p.note}` : '',
      p.lunch ? 'A quick one for your lunch break.' : '',
      `Done, or need another time? ${appUrl()}#today`,
    ];
    return { title: `${p.min} min · ${p.title}`, desc: lines.filter(Boolean).join('\n') };
  }
  async function exportDay() {
    if (NATIVE) {
      await nudgesOn(); return;
    }
    const k = today(), { plan } = planDay(k);
    const evs = plan.map(p => ({ uid: `${p.id}-${k}-${toHM(p.at).replace(':', '')}`, date: k, time: toHM(p.at), min: p.min, ...eventText(p), alarm: 0 }));
    const withLoop = !state.loopAdded;
    if (withLoop) evs.push(loopEvent());
    if (!evs.length) { toast('Nothing to remind you about today.'); return; }
    download(buildIcs(evs), `neuroplan-${k}.ics`);
    state.calDay = k; if (withLoop) state.loopAdded = true; save(); closeSheet(); render();
    toast('Open the downloaded file and add it to your calendar.');
  }
  function download(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); }

  // ---------- talking (browser speech recognition) ----------
  // Tap the mic and it listens straight away; words appear in the box as you speak.
  // Falls back to typing when the browser can't do speech (e.g. Firefox).
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  let rec = null, listening = false, spoken = '', emptyRuns = 0, endWaiters = [];
  // Quick capture: if you tapped the mic, said one short thing and stopped, it saves by itself (with Undo).
  let autoSave = false, autoTimer = null;
  const DANGLING = /\b(to|and|the|a|at|on|for|my|remind me|add|about|that|then|also|um|uh)$/i;
  function shortThing(text) {
    const t = text.trim();
    if (!t || t.split(/\s+/).length > 14 || DANGLING.test(t.replace(/[.!?,]+$/, ''))) return false;
    return !!quickParse(t) || offlineSort(t).length === 1;
  }
  const joinText = (a, b) => [a.trim(), b.trim()].filter(Boolean).join(' ');
  // Some Android phones repeat earlier words in later results; keep the longer one instead of doubling.
  const merge = (acc, t) => { const A = acc.toLowerCase(), T = t.toLowerCase(); return !A ? t : T.startsWith(A) ? t : A.endsWith(T) ? acc : acc + ' ' + t; };
  function setDraft(v) {
    state.draft = v; state.draftAt = Date.now(); save();
    const ta = $('#dumpText'); if (ta && ta.value !== v) { ta.value = v; ta.scrollTop = ta.scrollHeight; }
  }
  function micUI() {
    const b = $('#micBtn'), s = $('#micStatus');
    if (b) { b.classList.toggle('on', listening); b.setAttribute('aria-pressed', String(listening)); }
    if (s) s.textContent = micStatusText();
  }
  // Leftover text from an earlier visit (over 6 hours old) is dropped, so each new brain dump starts clean.
  // Recent text stays, so a ramble isn't lost if the app closes halfway through.
  const DRAFT_KEEP = 6 * 3600e3;
  function freshDraft() {
    if (state.draft && !listening && Date.now() - (state.draftAt || 0) > DRAFT_KEEP) { state.draft = ''; state.draftAt = 0; save(); }
  }
  function startListening() {
    if (!SR) return false;
    if (listening) return true;
    listening = true; emptyRuns = 0; spoken = state.draft;
    session(); micUI();
    return true;
  }
  function session() {
    let fin = '', interim = '', heard = false;
    const r = rec = new SR();
    r.lang = navigator.language || 'en-GB';
    r.continuous = true; r.interimResults = true;
    r.onresult = e => {
      if (rec !== r) return; // words arriving after you tapped Done or Cancel are ignored
      fin = ''; interim = '';
      for (let i = 0; i < e.results.length; i++) {
        const t = e.results[i][0].transcript.trim(); if (!t) continue;
        if (e.results[i].isFinal) fin = merge(fin, t); else interim = merge(interim, t);
      }
      heard = true;
      setDraft(joinText(spoken, merge(fin, interim)));
    };
    r.onerror = e => {
      const msg = { 'not-allowed': 'The microphone is blocked for this page. Allow it in your browser settings, or type instead.',
        'service-not-allowed': 'Talking isn’t available here. You can type instead.',
        'audio-capture': 'I couldn’t find a microphone. You can type instead.',
        network: 'Talking needs an internet connection. You can type instead.' }[e.error];
      if (msg) { listening = false; toast(msg); }
    };
    r.onend = () => {
      if (rec !== r) return;
      spoken = state.draft; // keep whatever was heard, even if it never became "final"
      emptyRuns = heard ? 0 : emptyRuns + 1;
      // Phones stop after a pause; keep listening until the person taps stop, but give up after a long silence.
      if (listening && heard && autoSave && view === 'dump' && shortThing(state.draft)) {
        // One short thing and a pause: finish and save it, unless they tap the mic again within a moment.
        listening = false; rec = null; micUI();
        const s = $('#micStatus'); if (s) s.textContent = 'Got it. Saving… (tap the mic to keep talking)';
        const said = state.draft; clearTimeout(autoTimer);
        autoTimer = setTimeout(() => { if (!listening && view === 'dump' && state.draft === said) { autoSave = false; sortDump(); } }, 1400);
        endWaiters.splice(0).forEach(f => f());
        return;
      }
      if (listening && emptyRuns < 2 && !document.hidden) { try { session(); return; } catch {} }
      if (listening && emptyRuns >= 2) toast('Paused. Tap the mic to keep talking.');
      listening = false; rec = null; micUI();
      endWaiters.splice(0).forEach(f => f());
    };
    try { r.start(); } catch { listening = false; rec = null; }
  }
  // Stops listening; resolves once the last words have arrived (or after 1.5 s).
  function stopListening() {
    if (!listening && !rec) return Promise.resolve();
    listening = false; micUI();
    const r = rec;
    return new Promise(res => {
      // After this resolves, that session can no longer change the text (see onresult).
      const done = () => { if (rec === r) rec = null; res(); };
      endWaiters.push(done); setTimeout(done, 1500);
      try { r?.stop(); } catch { done(); }
    });
  }

  // ---------- actions ----------
  const find = id => state.items.find(i => i.id === id);
  const A = {
    go: el => { closeSheet(); go(el.dataset.v); },
    talk: () => {
      closeSheet();
      if (view === 'dump') { clearTimeout(autoTimer); if (listening) { autoSave = false; stopListening(); } else startListening(); return; }
      // Start in the tap itself so the browser allows the microphone.
      freshDraft();
      autoSave = !state.draft.trim(); // only for a fresh capture, not when adding to an earlier ramble
      const ok = startListening(); go(ok ? 'dump' : 'dump/type');
    },
    // Cancel clears the box (with Undo, in case it was a long ramble).
    cancel: async () => {
      await stopListening();
      const had = state.draft; state.draft = ''; state.draftAt = 0; save(); go('today');
      if (had.trim()) toast('Cleared.', () => { state.draft = had; state.draftAt = Date.now(); save(); go('dump/type'); });
    },
    close: closeSheet,
    undo: () => { const u = lastUndo; $('#toast').hidden = true; hideUndoBar(); lastUndo = null; if (u) { closeSheet(); if (!$('#focus').hidden) closeFocus(); } u && u(); },
    sort: async () => { await stopListening(); const ta = $('#dumpText'); if (ta) state.draft = ta.value; save(); sortDump(); },
    redo: () => { state.pending = null; save(); go('dump'); },
    fix: el => fixSheet(+el.dataset.i),
    setkind: el => { const i = +el.dataset.i; state.pending[i] = convert(state.pending[i], el.dataset.k); save(); closeSheet(); render(); },
    drop: el => { state.pending.splice(+el.dataset.i, 1); save(); closeSheet(); render(); },
    accept: () => {
      const before = snapshot();
      const add = addItems(state.pending); state.pending = null; state.draft = ''; save();
      go('today');
      // Proof for the whole batch: everything is saved, and here's what comes first.
      const firsts = add.filter(i => i.kind === 'todo' || i.kind === 'habit' || i.kind === 'chore').map(i => ({ i, w: whenBack(i) })).filter(x => x.w);
      const order = piecesOn(today()).map(p => p.t.id), rank = x => { const n = order.indexOf(x.i.id); return n < 0 ? 1e9 : n; };
      firsts.sort((a, b) => rank(a) - rank(b)); // same order as Today shows them
      const next = firsts.find(x => x.w.step) || firsts[0];
      undoable(`Handled ✓ ${add.length} thing${add.length === 1 ? '' : 's'} saved.${next ? ` First up ${next.w.at}: ${next.w.step || next.i.title}.` : ' Nothing to hold in your head now.'}`, before);
    },
    start: el => openFocus(find(el.dataset.id)),
    fdone: () => { const m = focusMin(); closeFocus(); if (focusPick) completePick(focusPick, false, m); afterQuick(); },
    fpart: () => { const m = focusMin(); closeFocus(); if (focusPick) completePick(focusPick, true, m); afterQuick(); },
    fclose: () => { const m = focusMin(); closeFocus(); quick = null; pauseSheet(focusPick, m); },
    pausesave: el => { const t = find(el.dataset.id), s = t && curStep(t), v = ($('#pickup')?.value || '').trim().slice(0, 120); if (s) { if (v) s.pickup = v; else delete s.pickup; save(); render(); } closeSheet(); if (v) toast('Saved. It’ll say “Pick up” next time.'); },
    quick: () => quickSheet(),
    qplace: el => {
      quickPlace = el.dataset.p; quickPlaceAt = Date.now();
      document.querySelectorAll('.sheet-body [data-a="qplace"]').forEach(b => { const on = b === el; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
    },
    qgo: el => { const n = +el.dataset.n; quickPlaceAt = Date.now(); quick = { min: n, place: quickPlace, energy: quickEnergy, until: Date.now() + n * 60e3, seen: [], swaps: 0 }; quickShow(); },
    qenergy: el => {
      quickEnergy = el.dataset.e; quickPlaceAt = Date.now();
      document.querySelectorAll('.sheet-body [data-a="qenergy"]').forEach(b => { const on = b === el; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
    },
    rest: () => {
      const before = snapshot(), k = today(), tm = addDays(k, 1);
      // Reminders still set for later today move to the same time tomorrow.
      const ct = countToday(); ct.moved = [];
      for (const t of state.items) if (t.kind === 'todo' && t.date === k && t.time && !todoDone(t) && toMin(t.time) > nowMin()) { t.date = tm; ct.moved.push(t.id); }
      ct.rest = true; save(); render();
      undoable('Fresh start. Everything waits for tomorrow.', before);
    },
    unrest: () => {
      const ct = countToday(), tm = addDays(today(), 1);
      for (const t of state.items) if (ct.moved?.includes(t.id) && t.date === tm) t.date = today(); // reminders come back too
      ct.rest = false; ct.moved = []; save(); render(); toast('Welcome back. One small thing at a time.'); },
    qswap: () => { if (!quick) return; quick.swaps++; quickShow(); },
    qstart: () => {
      if (!quick?.cur) return;
      const left = Math.max(1, Math.round((quick.until - Date.now()) / 60e3)), p = quick.cur;
      if (p.type === 'list') { quick = null; closeSheet(); go('l/' + p.id); return; }
      if (p.look) { startFocus({ ...p, partial: true, look: true, title: `Just look at it: ${p.title}` }, 2); return; }
      startFocus(p, p.partial ? left : Math.max(1, Math.min(p.min, left)));
    },
    qmore: () => { if (quick) quickShow(); },
    qend: () => { quick = null; closeSheet(); toast('Enjoy the breather.'); },
    // "Not now" asks why, in one optional tap. Each answer gets its own kind of help.
    // From "just look" straight into the real step: the timer keeps counting, the real Done is back.
    lookreal: () => { const p = focusPick, t = p && find(p.id), st = focusStart; if (!t || t.kind !== 'todo') return; openFocus(t); focusStart = st; },
    rekind: el => {
      const it = find(el.dataset.id), k = el.dataset.k; if (!it || !KINDS[k] || k === it.kind) return;
      const before = snapshot(), nu = { ...convert(it, k), id: it.id, created: it.created };
      if (k === 'todo' && it.steps?.length) nu.steps = it.steps;
      state.items[state.items.indexOf(it)] = nu; save(); closeSheet();
      if (view === 'p' && k !== 'todo') go('plans'); else render();
      undoable(`Now a ${KINDS[k].one.toLowerCase()}.`, before);
    },
    editsteps: el => { const t = find(el.dataset.id); if (t) stepsSheet(t); },
    stepsave: el => {
      const t = find(el.dataset.id); if (!t) return;
      const before = snapshot(), get = (c, i) => document.querySelector(`#sheet .${c}[data-si="${i}"]`), out = [];
      t.steps.forEach((s, i) => {
        if (s.done) { out.push(s); return; }
        const v = (get('step-t', i)?.value || '').trim().slice(0, 160); if (!v) return;
        s.t = v; if (!s.wait) s.min = clampInt(get('step-m', i)?.value, 1, 120, s.min); out.push(s);
      });
      const nv = (get('step-t', 'new')?.value || '').trim().slice(0, 160);
      if (nv) out.push({ t: nv, min: clampInt(get('step-m', 'new')?.value, 1, 120, 10), wait: 0, done: false, where: guessWhere(nv + ' ' + t.title) });
      if (!out.some(s => !s.done) && !todoDone(t)) { toast('Keep at least one step, or remove the plan.'); return; }
      t.steps = out; save(); closeSheet(); render(); undoable('Saved.', before);
    },
    whynot: el => {
      const id = el.dataset.id;
      sheet(`<h2>What’s in the way?</h2><p class="m small">Any answer is fine. So is skipping this.</p>
        <div class="chips">${[['big', 'Too big'], ['boring', 'Boring'], ['dread', 'Dreading it'], ['time', 'Wrong time'], ['no', 'Not needed']].map(([r, l]) => `<button class="chip" data-a="why" data-r="${r}" data-id="${id}">${l}</button>`).join('')}</div>
        <button class="link quiet" data-a="notnow" data-id="${id}">Skip, move it to tomorrow</button>`);
    },
    why: el => {
      const t = find(el.dataset.id), s = t && curStep(t), id = el.dataset.id, r = el.dataset.r; if (!s) return;
      const tmr = `<button class="link quiet" data-a="notnow" data-id="${id}">Tomorrow instead</button>`;
      if (r === 'big') { closeSheet(); makeSmaller(t); return; }
      if (r === 'boring') return sheet(`<h2>Let’s make it less dull</h2>
        <button class="btn p" data-a="spark" data-k="clock" data-id="${id}">Beat the clock: 5 min</button>
        <button class="btn" data-a="spark" data-k="music" data-id="${id}">Music on, then start</button>
        <button class="btn" data-a="spark" data-k="place" data-id="${id}">Do it somewhere else</button>${tmr}`);
      if (r === 'dread') return sheet(`<h2>That’s a heavy one. Let’s make it lighter.</h2>
        <button class="btn p" data-a="spark" data-k="look" data-id="${id}">Just look at it (2 min)</button>
        <button class="btn" data-a="prep" data-id="${id}">${TALKY.test(s.t) ? 'Write what you’ll say first' : 'Add a tiny get-ready step'}</button>${tmr}`);
      if (r === 'time') return sheet(`<h2>When is better?</h2><div class="chips">
        <button class="chip" data-a="laterh" data-h="1" data-id="${id}">In 1 hour</button>
        <button class="chip" data-a="laterh" data-h="3" data-id="${id}">In 3 hours</button>
        <button class="chip" data-a="notnow" data-id="${id}">Tomorrow</button></div>`);
      sheet(`<h2>Then let it go</h2><p class="m small">Parked things stay safe in Plans.</p>
        <button class="btn" data-a="park" data-id="${id}">Park it for now</button>
        <button class="btn danger" data-a="del" data-id="${id}">Remove it</button>
        <button class="link quiet" data-a="close">Keep it</button>`);
    },
    spark: el => {
      const t = find(el.dataset.id), s = t && curStep(t), k = el.dataset.k; if (!s) return;
      if (k === 'place') { closeSheet(); toast('Good idea. Take it with you: it’s right here when you get there.'); return; }
      quick = null;
      const sub = { clock: 'Beat the clock: how far can you get in 5 minutes?', music: 'Music on first. Then just begin.', look: 'Just look at it. Nothing else is needed.' }[k];
      startFocus({ type: 'todo', id: t.id, title: k === 'look' ? `Just look at it: ${s.t}` : s.t, sub, min: s.min, pickup: s.pickup, partial: k === 'look', look: k === 'look' }, k === 'clock' ? 5 : k === 'look' ? 2 : s.min);
    },
    prep: el => {
      const t = find(el.dataset.id), s = t && curStep(t); if (!s) return;
      const before = snapshot();
      t.steps.splice(t.steps.indexOf(s), 0, { t: TALKY.test(s.t) ? 'Write down what you’ll say, in 3 short lines' : `Get things ready for: ${s.t}`, min: 3, wait: 0, done: false, where: s.where || 'any' });
      t.skips = 0; save(); closeSheet(); render(); undoable('Added a 3-minute first step. That’s all for now.', before);
    },
    laterh: el => {
      const t = find(el.dataset.id); if (!t) return;
      t.later = Date.now() + (+el.dataset.h) * 3600e3; save(); closeSheet(); render();
      const d = new Date(t.later); toast(`Okay. It’s back around ${niceTime(`${pad(d.getHours())}:${pad(Math.floor(d.getMinutes() / 5) * 5)}`)}.`);
    },
    notnow: el => {
      const t = find(el.dataset.id), before = snapshot();
      t.skips = (t.skips || 0) + 1; t.snooze = addDays(today(), 1); // "Not now" always works
      if (t.skips >= 3) {
        t.skips = 0; save(); render();
        sheet(`<h2>Moved to tomorrow.</h2><p class="m">This one keeps getting moved. That’s normal: the step is usually too big or too vague.</p>
          <button class="btn p" data-a="smaller" data-id="${t.id}">Make it smaller</button>
          <button class="btn" data-a="later" data-id="${t.id}">Move it to next week</button>
          <button class="btn" data-a="park" data-id="${t.id}">Park it for now</button>
          <button class="btn g" data-a="close">Leave it for tomorrow</button>`);
        return;
      }
      save(); render(); undoable('Moved to tomorrow. That’s okay.', before);
    },
    smaller: el => { closeSheet(); makeSmaller(find(el.dataset.id)); },
    nextnow: el => { const t = find(el.dataset.id); pendingUndo = null; closeSheet(); if (t) openFocus(t); },
    nodue: el => { const t = find(el.dataset.id); if (!t) return; t.due = null; save(); render(); toast('Okay. No date. It goes at its own pace.'); },
    setdue: el => { const t = find(el.dataset.id); if (!t) return; t.due = el.dataset.d; save(); render(); toast(`Okay. New finish: ${niceDay(t.due)}. Still on track.`); },
    later: el => { const t = find(el.dataset.id); t.snooze = addDays(today(), 7); t.skips = 0; save(); closeSheet(); render(); toast('Moved to next week.'); },
    // Parking keeps the steps (and what's ticked off), so un-parking picks up where you left off.
    park: el => { const t = find(el.dataset.id); const before = snapshot(); state.items[state.items.indexOf(t)] = { ...convert(t, 'park'), id: t.id, note: 'Parked from your plans', steps: t.steps, due: t.due }; save(); closeSheet(); render(); undoable('Parked. It’s safe in Plans.', before); },
    unpark: el => {
      const t = find(el.dataset.id), fresh = convert(t, 'todo');
      state.items[state.items.indexOf(t)] = { ...fresh, id: t.id, steps: t.steps?.length && !todoDone(t) ? t.steps : fresh.steps, due: t.due && t.due >= today() ? t.due : null };
      save(); closeSheet(); render(); toast('Added to your to-dos.');
    },
    waitdone: el => { const t = find(el.dataset.id), s = curStep(t); s.done = true; s.doneOn = today(); save(); render(); toast('Good. On to the next step.'); },
    waitmore: el => { const t = find(el.dataset.id); curStep(t).until = addDays(today(), 3); save(); render(); toast('I’ll ask again in 3 days.'); },
    more: () => { countToday().more = true; save(); render(); },
    habit: el => { const h = find(el.dataset.id), k = today(); h.log = h.log || {}; if (h.log[k]) delete h.log[k]; else h.log[k] = 1; save(); closeSheet(); render(); if (h.log[k]) toast('Done. That counts.'); },
    chore: el => { const c = find(el.dataset.id), k = today(); if (c.last === k) c.last = c.prev || null; else { c.prev = c.last; c.last = k; } save(); closeSheet(); render(); if (c.last === k) toast('Done. That counts.'); },
    step: el => { const t = find(el.dataset.id), s = t.steps[+el.dataset.i]; const before = snapshot(); s.done = !s.done; if (s.done) s.doneOn = today(); else delete s.doneOn; if (!s.wait) { const ct = countToday(); ct.n = Math.max(0, ct.n + (s.done ? 1 : -1)); } save(); render(); undoable(s.done ? 'Ticked off.' : 'Un-ticked.', before); },
    item: el => { const it = find(el.dataset.id); if (it?.kind === 'list') { closeSheet(); go('l/' + it.id); } else itemSheet(it); },
    tdone: el => { const t = find(el.dataset.id); if (t && curStep(t)) finishStep(t); },
    litem: el => {
      const l = find(el.dataset.id), x = l?.items[+el.dataset.i]; if (!x) return;
      x.done = !x.done;
      const all = x.done && l.items.every(y => y.done);
      if (all) countToday().n++;
      save(); render();
      if (all) toast('Got everything. That counts.');
    },
    ladd: el => {
      const l = find(el.dataset.id), inp = $('#lAdd'); if (!l || !inp) return;
      const add = splitList(inp.value); if (!add.length) { inp.focus(); return; }
      addItems([newItem({ kind: 'list', title: l.title, items: add })]); save(); render(); $('#lAdd')?.focus();
    },
    lclear: el => { const l = find(el.dataset.id), before = snapshot(); l.items = l.items.filter(x => !x.done); save(); render(); undoable('Cleared.', before); },
    del: el => { const before = snapshot(); state.items = state.items.filter(i => i.id !== el.dataset.id); save(); closeSheet(); if (view === 'p' || view === 'l') go('plans'); else render(); undoable('Removed.', before); },
    ics: el => ics(find(el.dataset.id)),
    plan: () => planSheet(),
    remind: () => exportDay(),
    ntest: () => window.NPNative.test().then(() => {
      closeSheet(); toast('A test nudge is coming in 10 seconds.');
      // Then ask, so a silent failure doesn't stay hidden.
      setTimeout(() => { if (document.hidden || !$('#sheet').hidden || !$('#focus').hidden) return;
        sheet(`<h2>Did your phone buzz?</h2><div class="duo"><button class="btn p" data-a="nyes">Yes ✓</button><button class="btn" data-a="nno">No</button></div>`); }, 16e3);
    }).catch(() => toast('Couldn’t send a test nudge.')),
    nyes: () => { closeSheet(); toast('Great. Nudges can reach you.'); },
    nno: () => nudgeSheet('Let’s check the switches. If all are ticked, restarting the phone often fixes it.'),
    nudgeset: () => nudgeSheet(),
    // Today's "⋯": the extras, out of the way.
    todaymenu: () => {
      const k = today(), any = !!nowPick() || piecesOn(k).length, reminded = NATIVE ? state.nudges : state.calDay === k;
      sheet(`<div class="todaymenu"><h2>More</h2>
        <button class="btn g" data-a="quick">I have some time</button>
        ${NATIVE && reminded ? `<button class="btn g" data-a="plan">Today’s nudges</button>` : `<button class="btn g" data-a="plan">Remind me today</button>`}
        ${any && !countToday().rest ? `<button class="btn g" data-a="rest">Rough day? Fresh start</button>` : ''}
        <button class="link quiet" data-a="close">Close</button></div>`);
    },
    weekok: () => { localStorage.setItem(WEEK_SEEN, today()); render(); },
    script: el => { const t = find(el.dataset.id); if (t?.kind === 'todo') scriptSheet(t); },
    sccopy: () => navigator.clipboard?.writeText(scriptLines().join('\n')).then(() => toast('Copied.'), () => toast('Couldn’t copy. You can read it from here.')),
    nfix: el => { const w = el.dataset.w; if (w === 'notes' && !state.nudges) { nudgesOn(); return; } window.NPNative.fix(w); },
    nbrandok: () => { localStorage.setItem(BRAND_OK, '1'); nudgeSheet(); },
    day: () => daySheet(false),
    wday: el => { const on = !el.classList.contains('on'); el.classList.toggle('on', on); el.setAttribute('aria-pressed', String(on)); },
    daysave: el => {
      const v = id => $(id)?.value || '', start = v('#dStart'), end = v('#dEnd'), ws = v('#wStart'), we = v('#wEnd'), ls = v('#lStart'), le = v('#lEnd');
      if (![start, end, ws, we].every(isTime)) { toast('Please fill in all four times.'); return; }
      if (end <= start && end > '05:00') { toast('The day has to end after it starts (or by 5 am, for night owls).'); return; } // ending at 1:30 am is fine
      if (we <= ws) { toast('Work has to end after it starts.'); return; }
      if (ls && (!isTime(le) || le <= ls)) { toast('Lunch has to end after it starts.'); return; }
      const workDays = [...document.querySelectorAll('.sheet-body [data-a="wday"].on')].map(b => +b.dataset.d).sort();
      state.day = { set: true, start, end, workStart: ws, workEnd: we, workDays, lunchStart: isTime(ls) ? ls : '', lunchEnd: isTime(le) ? le : '13:00' }; save();
      if (el.dataset.then) planSheet(); else { closeSheet(); render(); toast('Saved.'); }
    },
    loop: () => { download(buildIcs([loopEvent()]), 'neuroplan-daily-nudge.ics'); state.loopAdded = true; save(); toast('Open the downloaded file and add it to your calendar.'); },
    'ai-forget': () => { state.ai = { ...state.ai, enabled: false, key: '' }; save(); render(); toast('Key removed from this phone.'); },
    export: () => {
      const text = JSON.stringify({ ...state, ai: { ...state.ai, key: '' } }, null, 2), name = `neuroplan-backup-${today()}.json`;
      if (NATIVE) window.NPNative.shareFile(name, text).catch(() => toast('Couldn’t save the backup.'));
      else download(new Blob([text], { type: 'application/json' }), name);
    },
    backstart: el => { state.back = ''; save(); const it = find(el.dataset.id); render(); if (it) openFocus(it); },
    backok: () => { state.back = ''; save(); render(); },
    backups: () => {
      const list = readBackups();
      sheet(`<h2>Go back to an earlier day</h2><p class="m small">NeuroPlan saves a copy each day, for 7 days. Pick how things were at the start of that day. You can undo it.</p>
        ${list.map((b, i) => `<button class="btn" data-a="restore" data-i="${i}">${esc(cap1(niceDay(b.day)))} · ${b.n} thing${b.n === 1 ? '' : 's'}</button>`).join('')}
        <button class="btn g" data-a="close">Close</button>`);
    },
    restore: el => {
      const b = readBackups()[+el.dataset.i]; if (!b) return;
      const prev = JSON.stringify(state), key = state.ai.key, clean = sanitizeState(b.state);
      state = { ...clean, ai: { ...clean.ai, key } }; save(); closeSheet(); go('today'); render();
      toast(`Back to how things were at the start of ${niceDay(b.day)}.`, () => { state = JSON.parse(prev); save(); render(); });
    },
    reset: () => { if (confirm('Erase everything on this phone? The automatic backups from the last 7 days stay, in Settings → Backup.')) { localStorage.removeItem(KEY); state = defaults(); go('today'); render(); } },
  };
  const C = {
    due: el => { const t = find(el.dataset.id); if (!t) return; t.due = isDay(el.value) ? el.value : null; save(); render(); const r = track(t); if (r) toast(`${r.txt}.`); },
    draft: el => { state.draft = el.value; state.draftAt = Date.now(); save(); },
    rename: el => { const i = +el.dataset.i, it = state.pending[i]; it.title = cap1(el.value.trim().slice(0, 120)) || it.title; save(); render(); fixSheet(i); },
    // Simple edits after capture: name, day, time, how often.
    after: el => { localStorage.setItem(AFTER_KEY, ['ask', 'go', 'back'].includes(el.value) ? el.value : 'ask'); toast('Okay.'); },
    hard: el => { const t = find(el.dataset.id); if (!t) return; t.hard = el.checked; save(); render(); toast(el.checked ? 'Okay. That date stays put.' : 'Okay. That date can move if it needs to.'); },
    field: el => {
      const it = find(el.dataset.id); if (!it) return;
      const f = el.dataset.f, v = el.value.trim();
      if (f === 'title') { if (!v) { el.value = it.title; return; } it.title = cap1(v).slice(0, 120); }
      if (f === 'date') { it.date = isDay(v) ? v : null; if (!it.date && it.kind === 'todo') it.time = null; }
      if (f === 'time') it.time = isTime(v) && (it.kind !== 'todo' || it.date) ? v : null;
      if (f === 'every') it.every = clampInt(v, 1, 365, it.every);
      save(); render(); toast('Saved.');
    },
    'habit-time': el => { const h = find(el.dataset.id); if (!h) return; h.time = isTime(el.value) ? el.value : null; save(); render(); },
    'ai-on': el => { state.ai.enabled = el.checked; save(); render(); },
    nudges: async el => {
      if (el.checked) { if (!(await nudgesOn())) el.checked = false; return; }
      state.nudges = false; save(); render(); toast('Nudges are off. Nothing will buzz.');
    },
    'ai-key': el => { const v = el.value.trim(); if (v && !/^sk-ant-/.test(v)) { toast('That doesn’t look like a Claude key (they start with sk-ant-).'); return; } state.ai.key = v; save(); render(); toast('Key saved on this phone.'); },
    import: async el => {
      try {
        const s = JSON.parse(await el.files[0].text());
        if (!s || s.v !== 2 || !Array.isArray(s.items)) throw 0;
        const key = state.ai.key, clean = sanitizeState(s); // rebuilt field by field: a bad file can't break the app
        state = { ...clean, ai: { ...clean.ai, key } }; save(); render(); toast(`Backup loaded (${state.items.length} things).`);
      } catch { toast('That file isn’t a NeuroPlan backup.'); }
      finally { el.value = ''; } // so the same file can be picked again
    },
  };
  document.addEventListener('click', e => {
    const el = e.target.closest('[data-a]'); if (el && A[el.dataset.a]) { e.preventDefault(); A[el.dataset.a](el); return; }
    if (e.target.id === 'sheet') closeSheet();
  });
  document.addEventListener('change', e => { const el = e.target.closest('[data-change]'); if (el && C[el.dataset.change]) C[el.dataset.change](el); });
  document.addEventListener('input', e => {
    if (e.target.closest?.('.script')) { scriptFill(); return; }
    if (e.target.id !== 'dumpText') return;
    autoSave = false; clearTimeout(autoTimer);
    if (listening) stopListening(); // typing takes over from talking
    state.draft = e.target.value; state.draftAt = Date.now(); save();
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') { closeSheet(); closeFocus(); }
    if (e.key === 'Enter' && e.target.id === 'lAdd') { e.preventDefault(); A.ladd(e.target); }
  });
  window.addEventListener('hashchange', route);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { stopListening(); return; }
    if (NATIVE) checkHealth(); // back from the phone's settings: tick off what was fixed
    checkAway();
    if (view !== 'dump') render(); // new day when you come back
  });
  // A new day starts at midnight even if the app stays open.
  setInterval(() => { if (today() !== renderedDay && view !== 'dump' && $('#sheet').hidden && $('#focus').hidden) render(); }, 60e3);

  // Hooks for the Android app (native.js): notifications call these.
  if (NATIVE) window.NP = {
    get state() { return state; }, planDay, eventText, today, addDays, toHM, toast,
    // What's still open for this item right now (null = done or gone). A snooze is dropped once this changes.
    openKey: id => { const it = find(id); if (!it) return null;
      if (it.kind === 'todo') return todoDone(it) ? null : curStep(it)?.t || null;
      if (it.kind === 'habit') return it.log?.[today()] ? null : 'open';
      if (it.kind === 'chore') return it.last === today() ? null : 'open';
      return 'open'; },
    go: v => { closeSheet(); closeFocus(); if (location.hash !== '#' + v) go(v); },
    // Tapping a nudge shows the thing; Start opens the timer; Done ticks it off (with Undo).
    showById: id => { const it = find(id); if (!it) return; if (it.kind === 'todo') return; itemSheet(it); },
    startById: id => {
      const it = find(id); if (!it) return;
      if (it.kind === 'todo') { if (!curStep(it)?.wait) openFocus(it); return; }
      if (it.kind === 'habit') startFocus({ type: 'habit', id: it.id, title: it.tiny ? `${it.title}: ${it.tiny}` : it.title, sub: 'The tiny version counts', min: 10 }, 10);
      if (it.kind === 'chore') startFocus({ type: 'chore', id: it.id, title: it.enough ? `${it.title}: just ${it.enough}` : it.title, sub: 'Any amount counts', min: 15 }, 15);
    },
    doneById: id => {
      const it = find(id); if (!it) return;
      if (it.kind === 'todo') { if (curStep(it)) finishStep(it, focusTook(id)); return; }
      if (it.kind === 'habit' && !it.log?.[today()]) completePick({ type: 'habit', id }, false);
      if (it.kind === 'chore' && it.last !== today()) completePick({ type: 'chore', id }, false);
    },
    // What the home-screen widgets show: the Now card, the day line and the first list.
    homeData: () => {
      const k = today(), ct = countToday(), pcs = piecesOn(k), dt = doneToday(), tot = dt + pcs.length, t = nowPick();
      const mins = state.items.reduce((n, x) => n + (x.kind === 'todo' ? x.steps.filter(s => s.doneOn === k).reduce((a, s) => a + pieceMin(s), 0) : 0), 0) + pcs.reduce((a, p) => a + pieceMin(p.s), 0);
      const evening = !ct.more && !(t && t.time) && ((dt > 0 && !pcs.length) || dayNowMin() >= dayEndMin() - 120);
      const s = t && curStep(t);
      const now = ct.rest || evening || !s || s.wait ? null : { id: t.id, title: s.t, min: pieceMin(s), sub: realSteps(t).length > 1 ? t.title : '', n: Math.min(tot, dt + 1), total: tot };
      const l = state.items.find(x => x.kind === 'list' && x.items.some(o => !o.done));
      const open = l ? l.items.map((o, i) => ({ i, t: o.t, done: o.done })).filter(o => !o.done) : [];
      return { now, day: ct.rest || !tot ? '' : pcs.length ? `Today: ${tot} piece${tot === 1 ? '' : 's'} · about ${mins} min` : 'Today’s pieces are done ✓',
        list: l ? { id: l.id, title: l.title, items: open.slice(0, 4).map(({ i, t }) => ({ i, t })), more: Math.max(0, open.length - 4) } : null };
    },
    // Grocery ticks made on the widget, without opening the app.
    homeTicks: ticks => {
      let n = 0;
      for (const { id, i } of ticks || []) { const l = find(id), o = l?.kind === 'list' && l.items[+i]; if (o && !o.done) { o.done = true; n++; } }
      if (n) { save(); render(); }
    },
    // Shared text, the quick tile and widgets (native.js passes them on).
    incoming: o => {
      if (!o || typeof o.action !== 'string') return;
      if (o.action === 'done' && !$('#focus').hidden && focusPick?.id === o.id) { (focusPick.look ? A.fpart : A.fdone)(); return; } // the real Done: minutes counted
      if (!$('#focus').hidden) { if (o.action === 'done') closeFocus(); else { A.fclose(); closeSheet(); } } // pause etc.: a running timer keeps its minutes; done: no "Paused" note
      closeSheet();
      if (o.action === 'share' && typeof o.text === 'string') return shared(o.text, typeof o.subject === 'string' ? o.subject : '');
      if (o.action === 'pause') { if (!$('#focus').hidden) A.fclose(); return; } // pause sheet: minutes counted, "where did you stop?"
      if (o.action === 'open' && typeof o.id === 'string') { const it = find(o.id); if (it) go(it.kind === 'list' ? 'l/' + it.id : it.kind === 'todo' ? 'p/' + it.id : 'today'); return; }
      if (o.action === 'chip') { stopListening(); if (o.i === 'buy' && !/^buy\b/i.test(state.draft.trim())) setDraft((state.draft.trim() ? state.draft.trim() + ' ' : '') + 'Buy '); go('dump/type'); return; }
      if (o.action === 'capture' || o.action === 'talk') { if (view === 'dump') { if (!listening) startListening(); } else A.talk(); return; }
      if (o.action === 'type') { stopListening(); go('dump/type'); return; }
      if ((o.action === 'start' || o.action === 'done') && typeof o.id === 'string') { if (location.hash !== '#today') go('today'); setTimeout(() => window.NP[o.action + 'ById'](o.id), 50); }
    },
    // Back button: close whatever is on top. Returns true if something was closed.
    back: () => {
      if (!$('#focus').hidden) { closeFocus(); quick = null; return true; }
      if (!$('#sheet').hidden) { closeSheet(); return true; }
      return false;
    },
  };
  if (NATIVE) { window.NPNative.reschedule(); checkHealth(); window.NPNative.incoming?.(); }
  if (!NATIVE && 'serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  checkAway();
  route();
  // After an update: one or two plain lines on what changed, once. Never on a fresh install.
  { const was = localStorage.getItem(VER_KEY); localStorage.setItem(VER_KEY, VERSION);
    if (was && was !== VERSION && WHATS_NEW && !loadProblem) setTimeout(() => toast(`New in v${VERSION}: ${WHATS_NEW}`), 900); }
  if (loadProblem) setTimeout(() => toast(loadProblem === 'restored'
    ? 'Your saved things couldn’t be read, so I brought back the newest daily backup. Nothing was deleted.'
    : 'Your saved things couldn’t be read. A copy is kept safe on this phone; nothing was deleted.'), 600);
})();
