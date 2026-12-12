// NeuroPlan: an offline, local-only planner for neurodivergent brains.
// No AI, no accounts, no network calls. All data lives in this browser's localStorage.
'use strict';
(() => {
  // ---------- tiny helpers ----------
  const KEY = 'neuroplan.v1';
  const DAY = 864e5, MIN = 6e4;
  const $ = (s, r = document) => r.querySelector(s);
  const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = n => String(n).padStart(2, '0');
  const toMin = hm => { const [h, m] = String(hm || '0:0').split(':').map(Number); return (h || 0) * 60 + (m || 0); };
  const startOfDay = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const dayKey = d => { const x = new Date(d); return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`; };
  const parseDay = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
  const atTime = (date, hm) => { const x = startOfDay(date); x.setMinutes(toMin(hm)); return x.getTime(); };
  const hhmm = ms => { const d = new Date(ms); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const round5 = m => Math.max(5, Math.ceil(m / 5) * 5);
  const fmtTime = ms => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const fmtDur = m => m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ' ' + (m % 60) + ' min' : ''}`;
  const fmtDay = ms => {
    const k = dayKey(ms), now = Date.now();
    if (k === dayKey(now)) return 'Today';
    if (k === dayKey(addDays(now, 1))) return 'Tomorrow';
    return new Date(ms).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });
  };
  const fmtLong = ms => new Date(ms).toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });
  const cap = s => { s = String(s || '').trim(); return s.charAt(0).toUpperCase() + s.slice(1); };
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const deadlineEnd = k => atTime(parseDay(k), '23:59');

  const ENERGY = { low: '🪶 Low energy', med: '🔋 Medium', high: '⚡ High focus' };
  const ENERGY_SHORT = { low: '🪶 low', med: '🔋 medium', high: '⚡ high' };
  const CONTEXT = { '': 'Anywhere', home: '🏠 At home', out: '🚶 Out and about', computer: '💻 On a computer', phone: '📞 Phone call', hours: '🕘 Office hours only' };
  const MINUTES = [5, 10, 15, 20, 30, 45, 60, 90, 120, 180, 240];
  const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  const MSG = {
    gentle: {
      done: ['Nice. That’s one less thing to carry.', 'Done. You showed up, and that counts.', 'Lovely. Take a breath before the next one.', 'That’s done. Well handled.'],
      moved: ['No problem, moved. Plans are allowed to change.', 'Moved. Nothing is broken.', 'Okay, it’s moved. You’re doing fine.'],
      empty: 'Nothing else planned for today. Rest counts too. 🌿',
    },
    direct: {
      done: ['Done.', 'Checked off.', 'Done. Next.'],
      moved: ['Moved.', 'Rescheduled.'],
      empty: 'Nothing else planned today.',
    },
    playful: {
      done: ['Boom! 🎉', 'Look at you go! ✨', 'Achievement unlocked 🏆', 'Smashed it 💥'],
      moved: ['Moved it. Future you has got this 😎', 'Off it goes to later 🚀'],
      empty: 'Free time unlocked 🎈',
    },
  };
  const say = k => { const t = MSG[state.settings.tone] || MSG.gentle; return Array.isArray(t[k]) ? pick(t[k]) : t[k]; };

  // ---------- state ----------
  function defaults() {
    return {
      v: 1,
      settings: {
        dayStart: '09:00', dayEnd: '21:00', peakStart: '10:00', peakEnd: '13:00', dipStart: '14:30', dipEnd: '16:30',
        buffer: 10, maxFocus: 180, maxTasks: 4, tone: 'gentle', planDays: 14, justOne: false, lowSpoonDay: null, readable: false,
      },
      projects: [], steps: [], inbox: [], notDoing: [], draft: null, aiReview: null, checkin: null, reminders: [], notes: [], aiLog: [], confirm: [],
      ai: { enabled: false, key: '', inTok: 0, outTok: 0 }, history: [], log: [], focus: null, wrappedDay: null,
      busy: [
        { id: uid(), title: 'Lunch', weekly: true, days: [0, 1, 2, 3, 4, 5, 6], start: '12:30', end: '13:15', protect: true },
        { id: uid(), title: 'Dinner', weekly: true, days: [0, 1, 2, 3, 4, 5, 6], start: '18:30', end: '19:15', protect: true },
      ],
    };
  }
  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return defaults();
      const s = JSON.parse(raw), d = defaults();
      return { ...d, ...s, settings: { ...d.settings, ...(s.settings || {}) } };
    } catch { return defaults(); }
  }
  let state = load();
  const save = () => localStorage.setItem(KEY, JSON.stringify(state));
  let undoSnap = null;
  const snapshot = () => { undoSnap = JSON.stringify(state); };

  const ui = { ask: null, prefer: null, weekDays: 7, dumpText: '' };
  let plan = null;

  const P = id => state.projects.find(p => p.id === id);
  const S = id => state.steps.find(s => s.id === id);
  const stepsOf = pid => state.steps.filter(s => s.projectId === pid).sort((a, b) => a.order - b.order);
  const isLowSpoon = () => state.settings.lowSpoonDay === dayKey(Date.now());
  const checkedIn = () => state.checkin && state.checkin.day === dayKey(Date.now()) ? state.checkin : null;

  function guessContext(t) {
    t = String(t || '').toLowerCase();
    if (/^(call|phone|ring)\b/.test(t)) return 'phone';
    if (/^(buy|post|pick up|collect|drop off)\b/.test(t)) return 'out';
    if (/^(email|e-mail|book online|search|google)\b/.test(t)) return 'computer';
    return '';
  }
  function newStep(o) {
    if (o && o.title && o.context === undefined) o = { ...o, context: guessContext(o.title) };
    return { id: uid(), projectId: null, title: '', minutes: 15, energy: 'med', context: '', starter: '', mvv: '', kind: 'task', done: false, order: 0, created: Date.now(), ...o };
  }
  function createProject(title, specs, extra = {}) {
    const p = { id: uid(), title: cap(title), deadline: null, status: 'active', created: Date.now(), ...extra };
    state.projects.push(p);
    specs.forEach((sp, i) => state.steps.push(newStep({
      projectId: p.id, order: i, title: sp.t, minutes: sp.m || 15, energy: sp.e || 'med', context: sp.c,
      starter: sp.s || '', mvv: sp.v || '', kind: sp.kind || 'task', waitDays: sp.days,
    })));
    return p;
  }

  // A step can be done right now if every earlier step in its project is done.
  function isAvailable(st) {
    if (!st || st.done || st.kind === 'wait') return false;
    if (!st.projectId) return true;
    const p = P(st.projectId);
    if (!p || p.status !== 'active') return false;
    return stepsOf(p.id).filter(s => s.order < st.order).every(s => s.done);
  }

  // Keep waiting periods and project status in sync with what's done.
  function normalize() {
    for (const p of state.projects) {
      const list = stepsOf(p.id);
      let allPrev = true, prevDoneAt = null;
      for (const st of list) {
        if (st.kind === 'wait' && !st.done) {
          if (allPrev && !st.waitStart) st.waitStart = prevDoneAt || Date.now();
          if (!allPrev && st.waitStart) delete st.waitStart;
        }
        if (!st.done) allPrev = false; else prevDoneAt = Math.max(prevDoneAt || 0, st.doneAt || 0) || null;
      }
      if (p.status === 'active' && list.length && list.every(s => s.done)) { p.status = 'done'; p.doneAt = Date.now(); }
    }
  }

  // Learn how long things really take (planning fallacy correction).
  function multiplier() {
    const h = state.history.slice(-20).filter(x => x.est > 0 && x.actual > 0);
    if (h.length < 3) return { value: 1, n: h.length };
    const r = h.map(x => x.actual / x.est).sort((a, b) => a - b);
    const med = r[Math.floor(r.length / 2)];
    return { value: Math.min(3, Math.max(0.75, Math.round(med * 20) / 20)), n: h.length };
  }

  // ---------- scheduler (plain code, no AI) ----------
  function subtract(free, [a, b]) {
    const out = [];
    for (const [s, e] of free) {
      if (b <= s || a >= e) { out.push([s, e]); continue; }
      if (a > s) out.push([s, a]);
      if (b < e) out.push([b, e]);
    }
    return out;
  }
  function busyOn(date) {
    const res = [], ds = startOfDay(date).getTime(), de = ds + DAY, wd = new Date(ds).getDay();
    for (const b of state.busy) {
      if (b.weekly) {
        if (!b.days.includes(wd)) continue;
        if (b.until && ds > b.until) continue;
        if (b.from && de <= b.from) continue;
        const s = atTime(date, b.start); let e = atTime(date, b.end);
        if (e <= s) e += DAY;
        res.push({ ...b, s, e });
      } else if (b.s < de && b.e > ds) res.push({ ...b });
    }
    return res.sort((x, y) => x.s - y.s);
  }
  function energyAt(ms) {
    const d = new Date(ms), m = d.getHours() * 60 + d.getMinutes(), st = state.settings;
    if (m >= toMin(st.peakStart) && m < toMin(st.peakEnd)) return 'high';
    if (m >= toMin(st.dipStart) && m < toMin(st.dipEnd)) return 'low';
    return 'med';
  }
  // Lower score = better match between the task's energy and the time of day.
  const SCORE = { high: { high: 0, med: 1, low: 3 }, med: { high: 0, med: 0, low: 1 }, low: { high: 0, med: 0, low: 0 } };

  function findSlot(day, earliest, dur, energy, win) {
    const st = state.settings, ms = dur * MIN;
    const marks = [st.peakStart, st.peakEnd, st.dipStart, st.dipEnd].map(h => atTime(day.date, h));
    let best = null;
    for (let [a, b] of day.free) {
      if (win) { a = Math.max(a, win[0]); b = Math.min(b, win[1]); }
      if (b - a < ms) continue;
      for (let t of [a, ...marks]) {
        t = Math.ceil(Math.max(t, a, earliest) / 3e5) * 3e5;
        if (t + ms > b) continue;
        const sc = SCORE[energy || 'med'][energyAt(t + ms / 2)];
        if (!best || sc < best.sc || (sc === best.sc && t < best.t)) best = { t, sc };
      }
    }
    return best;
  }

  function buildPlan() {
    normalize();
    const st = state.settings, now = Date.now(), mult = multiplier().value, buf = (+st.buffer || 0) * MIN;
    const today = startOfDay(now), days = [];
    for (let i = 0; i < (+st.planDays || 14); i++) {
      const date = addDays(today, i);
      let s = atTime(date, st.dayStart); const e = atTime(date, st.dayEnd);
      if (i === 0) s = Math.max(s, Math.ceil(now / 3e5) * 3e5);
      let free = s < e ? [[s, e]] : [], freeSoft = free;
      for (const b of busyOn(date)) { free = subtract(free, [b.s, b.e]); if (!b.soft) freeSoft = subtract(freeSoft, [b.s, b.e]); }
      days.push({ date, key: dayKey(date), free, freeSoft, focus: 0, count: 0, calls: 0, low: i === 0 && isLowSpoon() });
    }
    // Things already done today count towards today's limits, so you don't get overloaded.
    const todayK = dayKey(now);
    for (const l of state.log) if (dayKey(l.at) === todayK) { days[0].count++; days[0].focus += S(l.id)?.minutes || 0; }

    const items = [], unplanned = [], risks = [], waits = [];
    const horizon = days[days.length - 1].date.getTime() + DAY;
    // Steps you put in your calendar keep their time (📌). Reserve those first.
    const pinned = {};
    for (const stp of state.steps) {
      if (stp.done || !stp.pinAt || stp.kind === 'wait') continue;
      const dur = stp.pinDur || round5(stp.minutes || 15);
      if (stp.pinAt + dur * MIN <= now) continue; // missed: plan it again normally
      const p = stp.projectId && P(stp.projectId);
      if (p && p.status !== 'active') continue;
      const d = days.find(x => x.key === dayKey(stp.pinAt));
      if (!d) continue;
      reserve(d, stp.pinAt, stp.pinAt + dur * MIN + buf);
      d.focus += dur; d.count++; if (stp.context === 'phone') d.calls++;
      const it = { id: stp.id, s: stp.pinAt, e: stp.pinAt + dur * MIN, dur, pinned: true };
      pinned[stp.id] = it; items.push(it);
    }
    const reserve = (d, a, b) => { d.free = subtract(d.free, [a, b]); d.freeSoft = subtract(d.freeSoft, [a, b]); };
    const place = (stp, earliest, due) => {
      if (pinned[stp.id]) return pinned[stp.id];
      const dur = round5((stp.minutes || 15) * mult);
      const officeOnly = stp.context === 'phone' || stp.context === 'hours';
      let chosen = null, fallback = null;
      for (const d of days) {
        if (d.date.getTime() + DAY <= earliest) continue;
        const lim = d.low ? { focus: 90, count: 3 } : { focus: +st.maxFocus || 240, count: +st.maxTasks || 6 };
        if (d.low && stp.energy !== 'low' && d.bigUsed) continue; // a lighter day still keeps the most urgent thing
        if (d.count >= lim.count || (d.focus + dur > lim.focus && d.count > 0)) continue;
        if (stp.context === 'phone' && d.calls >= 1) continue; // max one phone call per day
        let win = null;
        if (officeOnly) {
          const wd = d.date.getDay();
          if (wd === 0 || wd === 6) continue;
          win = [atTime(d.date, '09:00'), atTime(d.date, '17:00')];
        }
        if (stp.context === 'out') win = [atTime(d.date, '08:30'), atTime(d.date, '20:00')]; // shops and errands

        const slot = findSlot(d, earliest, dur, stp.energy, win);
        if (!slot) continue;
        if (slot.sc <= 1) { chosen = { d, slot }; break; }
        if (!fallback) fallback = { d, slot };
      }
      chosen = chosen || fallback;
      let soft = false;
      // Soft (flexible) time is only used when a deadline would otherwise be missed.
      if ((!chosen || (due && chosen.slot.t + dur * MIN > due)) && due) {
        for (const d of days) {
          if (d.date.getTime() > due || d.date.getTime() + DAY <= earliest) continue;
          if (d.low && stp.energy !== 'low' && d.bigUsed) continue;
          const slot = findSlot({ ...d, free: d.freeSoft }, earliest, dur, stp.energy, officeOnly ? [atTime(d.date, '09:00'), atTime(d.date, '17:00')] : stp.context === 'out' ? [atTime(d.date, '08:30'), atTime(d.date, '20:00')] : null);
          if (slot && slot.t + dur * MIN <= due) { chosen = { d, slot }; soft = true; break; }
        }
      }
      if (!chosen) return null;
      const { d, slot } = chosen;
      reserve(d, slot.t, slot.t + dur * MIN + buf);
      d.focus += dur; d.count++; if (stp.context === 'phone') d.calls++;
      if (d.low && stp.energy !== 'low') d.bigUsed = true;
      const it = { id: stp.id, s: slot.t, e: slot.t + dur * MIN, dur, soft };
      items.push(it);
      return it;
    };

    const dl = x => x ? parseDay(x).getTime() : Infinity;
    const cmp = (a, b) => (a.dl === b.dl ? 0 : a.dl < b.dl ? -1 : 1) || a.created - b.created;
    const queue = [
      ...state.projects.filter(p => p.status === 'active').map(p => ({ p, dl: dl(p.deadline), created: p.created })),
      ...state.steps.filter(s => !s.projectId && !s.done).map(s => ({ s, dl: dl(s.deadline), created: s.created })),
    ].sort(cmp);

    for (const q of queue) {
      if (q.s) {
        const it = place(q.s, Math.max(now, q.s.notBefore || 0), q.s.deadline ? deadlineEnd(q.s.deadline) : null);
        if (!it) unplanned.push({ id: q.s.id, why: 'nofit' });
        else if (q.s.deadline && it.e > deadlineEnd(q.s.deadline)) risks.push({ stepId: q.s.id, finish: it.e });
        continue;
      }
      const p = q.p;
      let earliest = now, blocked = false, finish = null, afterWait = false;
      for (const stp of stepsOf(p.id)) {
        if (stp.done) continue;
        if (blocked) { unplanned.push({ id: stp.id, why: 'after' }); continue; }
        if (stp.kind === 'wait') {
          const startAt = stp.waitStart || earliest;
          const end = startAt + (stp.waitDays || 7) * DAY;
          waits.push({ id: stp.id, projectId: p.id, start: startAt, end, started: !!stp.waitStart });
          earliest = Math.max(end, startOfDay(now).getTime() + DAY);
          finish = end; afterWait = true;
          continue;
        }
        const from = Math.max(earliest, stp.notBefore || 0);
        if (from >= horizon) { unplanned.push({ id: stp.id, why: 'later', from }); earliest = from + (stp.minutes || 15) * MIN; finish = earliest; continue; }
        const it = place(stp, from, p.deadline ? deadlineEnd(p.deadline) : null);
        if (!it) { unplanned.push({ id: stp.id, why: 'nofit' }); blocked = true; continue; }
        it.tentative = afterWait && !it.pinned;
        earliest = it.e + buf; finish = it.e;
      }
      if (p.deadline && (blocked || (finish && finish > deadlineEnd(p.deadline)))) risks.push({ projectId: p.id, finish, blocked });
    }
    items.sort((a, b) => a.s - b.s);
    const byId = Object.fromEntries(items.map(i => [i.id, i]));
    return { items, byId, unplanned, risks, waits, days };
  }

  // ---------- rendering ----------
  const route = () => { const [v, id] = (location.hash.slice(1) || 'today').split('/'); return { v, id }; };
  const go = h => { if (location.hash !== '#' + h) location.hash = h; else render(); };

  function render() {
    plan = buildPlan();
    const { v, id } = route();
    const views = { today: vToday, library: vLibrary, projects: vLibrary, project: () => vProject(id), inbox: vInbox, week: vWeek, more: vMore, new: vNew, review: () => vReview() };
    $('#main').innerHTML = (views[v] || vToday)();
    document.querySelectorAll('.nav [data-v]').forEach(b => {
      const on = b.dataset.v === v || (v !== 'today' && b.dataset.v === 'library');
      b.classList.toggle('on', on);
      if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    const n = state.inbox.length + state.confirm.length;
    $('#inboxBadge').textContent = n ? String(n) : '';
    document.body.classList.toggle('readable', !!state.settings.readable);
    document.body.classList.toggle('no-fab', v === 'new');
    document.querySelectorAll('[data-w]').forEach(el => { el.style.width = el.dataset.w + '%'; });
    renderFocus();
  }

  const energyBadge = e => `<span class="badge e-${e || 'med'}">${ENERGY_SHORT[e || 'med']}</span>`;
  const stepMeta = (st, it) => {
    const parts = [];
    if (st.kind === 'wait') return '';
    parts.push(fmtDur(it ? it.dur : st.minutes || 15));
    parts.push(energyBadge(st.energy));
    if (st.context) parts.push(esc(CONTEXT[st.context]));
    return parts.join(' · ');
  };
  const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; };

  function welcome() {
    return `
    <section class="card hero">
      <h2>What’s on your mind?</h2>
      <p class="muted">Just one thing. Next you’ll break it into small steps, and I’ll find time for them.</p>
      <form data-form="start" class="stack">
        <label class="sr" for="startText">What do you want to get done?</label>
        <input id="startText" name="text" placeholder="e.g. renew my passport" autocomplete="off" required>
        <button class="btn primary big">Let’s go</button>
      </form>
      <p class="tiny">Tip: tap the 🎤 on your keyboard to talk instead of type.</p>
    </section>
    <p class="muted center">Or try one of these:</p>
    <div class="chips center">
      ${['renew my passport', 'book a doctor’s appointment', 'tidy my room', 'do my taxes'].map(t => `<button class="chip" data-a="start" data-text="${esc(t)}">${esc(t)}</button>`).join('')}
    </div>
    <p class="tiny center">🔒 Everything stays on this phone. No account. No internet needed.</p>`;
  }

  function vToday() {
    const now = Date.now(), todayK = dayKey(now);
    let h = `<header class="top today-top"><p class="muted">${fmtLong(now)}</p>
      <button class="btn small ${isLowSpoon() ? 'on' : 'ghost'}" data-a="lowspoon" aria-pressed="${isLowSpoon()}">${isLowSpoon() ? 'Lighter day: on' : 'Lighter day'}</button></header>`;
    if (!state.steps.length && !state.confirm.length) return h + welcome();

    // Things that need a quick answer come first, one line each.
    for (const r of state.reminders) {
      if (r.done || r.on > todayK) continue;
      h += `<section class="card ask"><p>${esc(r.ask)}</p>
        <div class="row"><button class="btn small primary" data-a="rem-yes" data-id="${r.id}">Yes</button><button class="btn small" data-a="rem-no" data-id="${r.id}">No</button></div></section>`;
    }
    for (const w of plan.waits) {
      if (!w.started || w.end > now) continue;
      const st = S(w.id);
      h += `<section class="card ask"><p>Has this happened: <strong>${esc(st.title)}</strong>?</p>
        <div class="row"><button class="btn small primary" data-a="waitdone" data-id="${st.id}">Yes</button><button class="btn small" data-a="waitmore" data-id="${st.id}">Not yet</button></div></section>`;
    }
    if (state.confirm.length) h += `<button class="card ask linkcard" data-a="confirm-open">${state.confirm.length} thing${state.confirm.length > 1 ? 's' : ''} to confirm before I add ${state.confirm.length > 1 ? 'them' : 'it'}</button>`;
    for (const r of plan.risks) {
      const name = r.projectId ? P(r.projectId)?.title : S(r.stepId)?.title;
      h += `<button class="card warn linkcard" ${r.projectId ? `data-a="open" data-id="${r.projectId}"` : ''}><strong>${esc(name)}</strong> might miss its deadline. Tap to look.</button>`;
    }

    const todayItems = plan.items.filter(i => dayKey(i.s) === todayK && !i.tentative);
    let nowSt = null, nowIt = null;
    if (state.focus && S(state.focus.id)) { nowSt = S(state.focus.id); nowIt = plan.byId[nowSt.id]; }
    else if (ui.prefer && isAvailable(S(ui.prefer))) { nowSt = S(ui.prefer); nowIt = plan.byId[nowSt.id]; }
    else if (todayItems[0]) { nowIt = todayItems[0]; nowSt = S(nowIt.id); }

    if (nowSt) {
      const proj = P(nowSt.projectId);
      const soon = !nowIt || nowIt.s <= now + 15 * MIN;
      const label = state.focus ? 'In progress' : soon ? 'Your next step' : `Next · ${fmtTime(nowIt.s)}`;
      h += `<section class="card now" aria-live="polite">
        <p class="eyebrow">${label}</p>
        <h2>${esc(nowSt.title)}</h2>
        <p class="muted">${proj ? esc(proj.title) + ' · ' : ''}${fmtDur(nowIt ? nowIt.dur : nowSt.minutes || 15)}</p>
        ${nowSt.starter ? `<p class="starter"><span class="tiny">Start small</span><br>${esc(nowSt.starter)}</p>` : ''}
        ${nowSt.kit ? `<button class="btn ghost small" data-a="kit-open" data-id="${nowSt.id}">Open your starter kit</button>` : ''}
        ${state.focus ? `<button class="btn primary big full" data-a="openfocus">Open timer</button>`
          : `<button class="btn primary big full" data-a="focus" data-id="${nowSt.id}">Start · ${fmtDur(nowIt ? nowIt.dur : nowSt.minutes || 15)}</button>`}
        <div class="row"><button class="btn" data-a="done" data-id="${nowSt.id}">Done</button>
        ${state.focus ? '' : `<button class="btn" data-a="cant" data-id="${nowSt.id}">Not now</button>`}</div>
      </section>`;
    } else {
      const next = plan.items.find(i => !i.tentative);
      h += `<section class="card now calm"><p class="eyebrow">Today</p><h2>Nothing else planned for today.</h2>
        ${next ? `<p class="muted">Next: ${esc(S(next.id).title)}, ${fmtDay(next.s)} ${fmtTime(next.s)}</p>
          <button class="btn" data-a="focus" data-id="${next.id}">Do it now anyway</button>` : ''}</section>`;
    }

    // A small sense of the rest of the day: the next three things, nothing more.
    const rows = [
      ...todayItems.filter(i => (!nowSt || i.id !== nowSt.id) && i.e > now).map(i => ({ s: i.s, t: S(i.id).title, task: true })),
      ...busyOn(now).filter(b => b.e > now).map(b => ({ s: Math.max(b.s, now), t: b.title, task: false, at: b.s })),
    ].sort((a, b) => a.s - b.s).slice(0, 3);
    if (rows.length) h += `<section class="strip"><p class="eyebrow muted-eyebrow">Your day</p><ul>${rows.map(r => `<li class="${r.task ? '' : 'fixed'}"><time>${fmtTime(r.at || r.s)}</time><span>${esc(r.t)}</span></li>`).join('')}</ul>
      <a class="more-link" href="#week">See the whole day</a></section>`;
    const guesses = assumedItems().length;
    if (guesses) h += `<p class="tiny center"><a href="#library">The AI made ${guesses} guess${guesses > 1 ? 'es' : ''}. Check ${guesses > 1 ? 'them' : 'it'}.</a></p>`;
    if (new Date().getHours() >= 19 && state.wrappedDay !== todayK) h += `<button class="btn ghost full" data-a="wrap">Wrap up the day</button>`;
    return h;
  }

  function quickWins(m) {
    const mult = multiplier().value, now = Date.now();
    const list = state.steps.filter(s => isAvailable(s) && round5((s.minutes || 15) * mult) <= m && !(s.notBefore > now) && !(s.pinAt > now + m * MIN))
      .sort((a, b) => {
        const da = P(a.projectId)?.deadline || a.deadline || '9999', db = P(b.projectId)?.deadline || b.deadline || '9999';
        const e = { low: 0, med: 1, high: 2 };
        return da.localeCompare(db) || (isLowSpoon() ? e[a.energy] - e[b.energy] : 0) || a.created - b.created;
      }).slice(0, 5);
    return list;
  }
  function openQuick(m, note) {
    const list = m ? quickWins(m) : [];
    openSheet(`${note ? `<p class="muted">${esc(note)} Here’s something smaller that fits now:</p>` : ''}<h2>How much time do you have?</h2>
      <div class="chips">${[5, 10, 15, 30, 60].map(x => `<button class="chip ${x === m ? 'on' : ''}" data-a="qw" data-m="${x}">${fmtDur(x)}</button>`).join('')}</div>
      ${!m ? '<p class="tiny">I’ll show small things that fit, ready to start.</p>' : list.length
        ? `<ul class="steps qw">${list.map(s => `<li><div class="grow"><strong>${esc(s.title)}</strong><small>${esc(P(s.projectId)?.title || 'Task')} · ${fmtDur(s.minutes || 15)} · ${energyBadge(s.energy)}${s.context ? ' · ' + esc(CONTEXT[s.context]) : ''}</small></div>
            <button class="btn small primary" data-a="qw-start" data-id="${s.id}">▶ Start</button></li>`).join('')}</ul>`
        : `<p class="muted">Nothing that small is ready right now.</p>${state.inbox.length ? '' : '<p class="tiny">A short break is a good use of the time too. 🌿</p>'}`}
      ${m && state.inbox.length ? `<button class="btn ghost full" data-a="qw-inbox">📥 Or sort your inbox (${state.inbox.length})</button>` : ''}`);
  }

  // ---------- calendar export (.ics file, made on this phone) ----------
  const icsEsc = t => String(t || '').replace(/\\/g, '\\\\').replace(/[;,]/g, m => '\\' + m).replace(/\r?\n/g, '\\n');
  const icsTime = ms => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  function makeICS(items) {
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//NeuroPlan//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
    for (const it of items) {
      const st = S(it.id), p = P(st.projectId);
      const desc = [p ? 'Project: ' + p.title : '', st.starter ? 'Start with: ' + st.starter : '', st.mvv ? 'Minimum version: ' + st.mvv : '', 'Planned by NeuroPlan'].filter(Boolean).join('\n');
      lines.push('BEGIN:VEVENT', `UID:${st.id}-${it.s}@neuroplan.local`, `DTSTAMP:${icsTime(Date.now())}`, `DTSTART:${icsTime(it.s)}`, `DTEND:${icsTime(it.e)}`,
        `SUMMARY:${icsEsc(st.title)}`, `DESCRIPTION:${icsEsc(desc)}`,
        'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsEsc(st.title)}`, 'TRIGGER:-PT5M', 'END:VALARM', 'END:VEVENT');
    }
    lines.push('END:VCALENDAR');
    return lines.join('\r\n') + '\r\n';
  }
  function saveICS(items, name) {
    const blob = new Blob([makeICS(items)], { type: 'text/calendar' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  function pinItems(items) { snapshot(); for (const it of items) { const st = S(it.id); st.pinAt = it.s; st.pinDur = it.dur; } save(); }
  function gcalLink(it) {
    const st = S(it.id), p = P(st.projectId);
    const q = new URLSearchParams({ action: 'TEMPLATE', text: st.title, dates: `${icsTime(it.s)}/${icsTime(it.e)}`, details: [p ? 'Project: ' + p.title : '', st.starter ? 'Start with: ' + st.starter : ''].filter(Boolean).join('\n') });
    return 'https://calendar.google.com/calendar/render?' + q;
  }
  function openCal(id) {
    const st = S(id), it = plan.byId[id]; if (!st || !it) return;
    openSheet(`<h2>Add to your calendar</h2>
      <p><strong>${esc(st.title)}</strong><br><span class="muted">${fmtDay(it.s)}, ${fmtTime(it.s)}–${fmtTime(it.e)}</span></p>
      <p class="tiny">Your calendar will remind you 5 minutes before, and NeuroPlan keeps this time fixed (📌) instead of moving it around.</p>
      <div class="stack">
        <button class="btn primary full" data-a="cal-file" data-id="${st.id}">📅 Save calendar file</button>
        <a class="btn full" data-a="cal-g" data-id="${st.id}" href="${esc(gcalLink(it))}" target="_blank" rel="noopener noreferrer">Open in Google Calendar</a>
      </div>
      <p class="tiny">Calendar file: open it from your downloads and choose Samsung Calendar. Nothing leaves your phone.<br>Google Calendar: opens Google’s page with the details filled in, so the title is sent to Google.</p>`);
  }

  function projectSummary(p) {
    const list = stepsOf(p.id), done = list.filter(s => s.done).length;
    const next = list.find(s => !s.done);
    const risk = plan.risks.find(r => r.projectId === p.id);
    const wait = next && next.kind === 'wait' ? plan.waits.find(w => w.id === next.id) : null;
    return `<button class="card proj" data-a="open" data-id="${p.id}">
      <div class="row between"><strong>${esc(p.title)}</strong>${p.deadline ? `<span class="badge ${risk ? 'b-warn' : ''}">by ${fmtDay(parseDay(p.deadline))}</span>` : ''}</div>
      <div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="${list.length}" aria-valuenow="${done}"><span data-w="${list.length ? Math.round((done / list.length) * 100) : 0}"></span></div>
      <p class="tiny">${done}/${list.length} steps${next ? ` · ${wait ? '⏳ Waiting: ' + esc(next.title) : 'Next: ' + esc(next.title)}` : ''}</p>
    </button>`;
  }

  function vProjects() {
    const active = state.projects.filter(p => p.status === 'active');
    const parked = state.projects.filter(p => p.status === 'parked');
    const done = state.projects.filter(p => p.status === 'done');
    const singles = state.steps.filter(s => !s.projectId).sort((a, b) => a.done - b.done || a.created - b.created);
    let h = `<header class="top"><h1>Projects</h1><button class="btn primary" data-a="newproj">+ New</button></header>`;
    if (active.length > 3) h += `<p class="card soft tiny">You have ${active.length} active projects. Fewer at once usually feels lighter. Parking one is a valid choice.</p>`;
    h += active.length ? active.map(projectSummary).join('') : `<p class="muted center">No active projects. That’s allowed.</p>`;
    if (singles.length) {
      h += `<h3 class="section">Single tasks</h3><ul class="steps">${singles.map(stepRow).join('')}</ul>`;
    }
    if (parked.length) h += `<details><summary>Parked (${parked.length})</summary>${parked.map(projectSummary).join('')}</details>`;
    if (done.length) h += `<details><summary>Finished (${done.length}) 🎉</summary>${done.map(projectSummary).join('')}</details>`;
    return h;
  }

  function stepRow(st) {
    const it = plan.byId[st.id];
    if (st.kind === 'wait') {
      const w = plan.waits.find(x => x.id === st.id);
      const info = st.done ? 'Finished' : w && w.started ? `Waiting since ${fmtDay(w.start)} · expected around ${fmtDay(w.end)}` : `About ${st.waitDays} days, starts after the step before`;
      return `<li class="step wait ${st.done ? 'done' : ''}"><span class="check" aria-hidden="true">${st.done ? '✓' : '⏳'}</span>
        <div class="grow" data-a="edit" data-id="${st.id}" role="button" tabindex="0"><div class="t">${esc(st.title)}</div><div class="meta">${info}</div></div>
        ${!st.done && w && w.started ? `<button class="btn small" data-a="waitdone" data-id="${st.id}">It’s done</button>` : ''}
        ${st.projectId ? orderBtns(st) : ''}</li>`;
    }
    const un = plan.unplanned.find(u => u.id === st.id);
    let when = '';
    if (st.done) when = `done ${fmtDay(st.doneAt)}`;
    else if (it) when = `${it.tentative ? 'around ' : ''}${fmtDay(it.s)} ${fmtTime(it.s)}`;
    else if (un && un.why === 'nofit') when = '<span class="warn-text">doesn’t fit yet. Try making it smaller?</span>';
    else if (un && un.why === 'later') when = `around ${fmtDay(un.from)}`;
    else if (un && un.why === 'after') when = 'after the step before';
    return `<li class="step ${st.done ? 'done' : ''}">
      <button class="check" data-a="toggle" data-id="${st.id}" aria-label="${st.done ? 'Mark not done' : 'Mark done'}: ${esc(st.title)}">${st.done ? '✓' : ''}</button>
      <div class="grow" data-a="edit" data-id="${st.id}" role="button" tabindex="0"><div class="t">${esc(st.title)}</div>
      <div class="meta">${stepMeta(st, it)}${when ? ' · ' + when : ''}</div></div>
      ${st.projectId ? orderBtns(st) : ''}</li>`;
  }
  const orderBtns = st => `<div class="ord"><button data-a="up" data-id="${st.id}" aria-label="Move up">↑</button><button data-a="down" data-id="${st.id}" aria-label="Move down">↓</button></div>`;

  function vProject(id) {
    const p = P(id);
    if (!p) return `<p class="muted">That project doesn’t exist anymore. <a href="#library">Back to Library</a></p>`;
    const list = stepsOf(p.id), risk = plan.risks.find(r => r.projectId === p.id);
    let h = `<a class="back" href="#library">‹ Library</a>
      <header class="top"><h1>${esc(p.title)}</h1><button class="btn small" data-a="rename" data-id="${p.id}">Rename</button></header>`;
    if (p.status === 'parked') h += `<p class="card soft">🅿️ Parked. Nothing here is being planned. <button class="btn small" data-a="unpark" data-id="${p.id}">Bring it back</button></p>`;
    if (p.status === 'done') h += `<p class="card soft">🎉 Finished. Nice work.</p>`;
    h += `<label class="field">When does this need to be done by? <span class="muted">(optional)</span>
      <input type="date" value="${esc(p.deadline || '')}" data-change="deadline" data-id="${p.id}"></label>`;
    if (risk) h += `<p class="card warn tiny">This might not be finished by the deadline${risk.blocked ? ' (a step doesn’t fit in the calendar yet)' : risk.finish ? `. The plan finishes around ${fmtDay(risk.finish)}` : ''}. Options: make steps smaller, free up time, or move the deadline.</p>`;
    h += `<ul class="steps">${list.map(stepRow).join('')}</ul>
      <form data-form="addstep" class="row" data-id="${p.id}">
        <label class="sr" for="addStep">Add a step</label>
        <input id="addStep" name="t" placeholder="Add a step…" autocomplete="off" required>
        <button class="btn">Add</button>
      </form>
      <div class="row wrap gap-top">
        <button class="btn small" data-a="addwait" data-id="${p.id}">⏳ Add a waiting period</button>
        ${p.status === 'active' ? `<button class="btn small" data-a="park" data-id="${p.id}">🅿️ Park for now</button>` : ''}
        <button class="btn small danger" data-a="delproj" data-id="${p.id}">Delete project</button>
      </div>`;
    return h;
  }

  function vInbox() {
    let h = `<a class="back" href="#library">‹ Library</a><header class="top"><h1>To sort</h1></header>
      <section class="card"><form data-form="dump" class="stack">
        <label for="dump">Brain dump. Get it out of your head. One thing per line (or separated by commas).</label>
        <textarea id="dump" name="text" rows="4" placeholder="call dentist&#10;buy envelopes&#10;passport">${esc(ui.dumpText || '')}</textarea>
        <div class="row wrap"><button class="btn primary">Add to inbox</button>
        ${aiOn() ? `<button type="button" class="btn" data-a="ai-dump" ${aiBusy ? 'disabled' : ''}>${aiBusy ? '✨ Thinking…' : '✨ Make plans with AI'}</button>` : ''}</div>
        ${aiOn() ? '' : `<p class="tiny">Want help turning this into steps? Turn on the optional AI helper in <a href="#more">Settings</a>.</p>`}</form></section>
      ${state.aiReview ? `<section class="card soft"><p>✨ You have AI suggestions waiting for you to review.</p><button class="btn small primary" data-a="nav" data-v="review">Review them</button></section>` : ''}
      ${aiOn() && state.inbox.length > 1 ? `<button class="btn full" data-a="ai-inbox" ${aiBusy ? 'disabled' : ''}>${aiBusy ? '✨ Thinking…' : `✨ Sort my whole inbox (${state.inbox.length}) with AI`}</button>` : ''}`;
    if (!state.inbox.length) h += `<p class="muted center">Inbox is empty. Your head might feel a little lighter. 🌿</p>`;
    else h += `<ul class="inbox">${state.inbox.map(i => `<li class="card">
        <p>${esc(i.text)}</p>${i.q ? `<p class="tiny ai-q">AI question: ${esc(i.q)}</p>` : ''}
        <div class="row wrap">
          <button class="btn small primary" data-a="in-plan" data-id="${i.id}">Plan it</button>
          <button class="btn small" data-a="in-task" data-id="${i.id}">Quick task</button>
          <button class="btn small" data-a="in-not" data-id="${i.id}">Not doing this</button>
          <button class="btn small ghost" data-a="in-del" data-id="${i.id}" aria-label="Delete">🗑</button>
        </div></li>`).join('')}</ul>`;
    if (state.notDoing.length) h += `<details><summary>Consciously not doing (${state.notDoing.length})</summary>
      <p class="tiny">You can’t do everything. Choosing is a skill, not a failure.</p>
      <ul class="plain">${state.notDoing.map(i => `<li>${esc(i.text)} <button class="btn small ghost" data-a="in-restore" data-id="${i.id}">Bring back</button></li>`).join('')}</ul></details>`;
    return h;
  }

  function vWeek() {
    const k0 = dayKey(Date.now()), calN = plan.items.filter(i => dayKey(i.s) === k0 && !i.tentative && !i.pinned && i.s > Date.now()).length;
    let h = `<a class="back" href="#today">‹ Today</a><header class="top"><h1>Your plan</h1></header>
      ${calN ? `<button class="btn full" data-a="cal-day">Put today’s plan in my calendar (${calN})</button>` : ''}
      <div class="row wrap">
        <button class="btn small" data-a="busy-add">+ Busy time</button>
        <label class="btn small">📅 Import calendar file<input type="file" accept=".ics,text/calendar" hidden data-change="ics"></label>
        <button class="btn small" data-a="busy-list">Manage busy &amp; protected time</button>
      </div>
      <p class="tiny">Your plan rebuilds itself whenever something changes. Nothing is ever “overdue”.</p>`;
    for (const d of plan.days.slice(0, ui.weekDays)) {
      const busy = busyOn(d.date).map(b => ({ s: b.s, e: b.e, html: `${esc(b.title)}${b.protect ? ' 🌿' : ''}${b.soft ? ' <small>flexible</small>' : ''}${b.kind === 'event' ? ' <small>fixed event</small>' : ''}`, cls: b.protect ? 'protect' : 'busy', a: `data-a="busy-edit" data-id="${b.id}"` }));
      const its = plan.items.filter(i => dayKey(i.s) === d.key).map(i => ({ s: i.s, e: i.e, html: `<strong>${i.pinned ? '📌 ' : ''}${esc(S(i.id).title)}</strong> <small>${esc(P(S(i.id).projectId)?.title || '')}${i.soft ? ' · uses flexible time to meet the deadline' : ''}</small>`, cls: 'task' + (i.tentative ? ' tentative' : ''), a: `data-a="edit" data-id="${i.id}"` }));
      const rows = [...busy, ...its].sort((a, b) => a.s - b.s);
      h += `<section class="day"><h3>${fmtDay(d.date)}${d.low ? ' · 🥄 low-energy' : ''}</h3>
        ${rows.length ? `<ol class="timeline">${rows.map(r => `<li class="${r.cls}"><time>${fmtTime(r.s)}–${fmtTime(r.e)}</time><div ${r.a} role="button" tabindex="0">${r.html}</div></li>`).join('')}</ol>` : `<p class="tiny muted">Nothing planned. Open space.</p>`}</section>`;
    }
    if (ui.weekDays < plan.days.length) h += `<button class="btn ghost full" data-a="moredays">Show more days</button>`;
    if (plan.waits.length) h += `<h3 class="section">Waiting for</h3><ul class="plain">${plan.waits.map(w => `<li>⏳ ${esc(S(w.id).title)} <span class="tiny">(${esc(P(w.projectId).title)}) · ${w.started ? 'expected around ' + fmtDay(w.end) : 'not started yet'}</span></li>`).join('')}</ul>`;
    const nofit = plan.unplanned.filter(u => u.why === 'nofit');
    if (nofit.length) h += `<h3 class="section">Didn’t fit yet</h3><p class="tiny">These are too big for the free time in the next two weeks. Making them smaller usually helps.</p><ul class="steps">${nofit.map(u => stepRow(S(u.id))).join('')}</ul>`;
    return h;
  }

  function vMore() {
    const st = state.settings, m = multiplier(), todayK = dayKey(Date.now());
    const weekAgo = Date.now() - 7 * DAY;
    const doneToday = state.log.filter(l => dayKey(l.at) === todayK).length;
    const doneWeek = state.log.filter(l => l.at >= weekAgo).length;
    const timeIn = (k, label) => `<label class="field inline">${label}<input type="time" value="${esc(st[k])}" data-change="set" data-key="${k}"></label>`;
    const numIn = (k, label, min, max, stp) => `<label class="field inline">${label}<input type="number" inputmode="numeric" min="${min}" max="${max}" step="${stp}" value="${esc(st[k])}" data-change="set" data-key="${k}"></label>`;
    const tog = (k, label, hint) => `<label class="toggle"><input type="checkbox" ${st[k] ? 'checked' : ''} data-change="set" data-key="${k}"><span><strong>${label}</strong><br><small>${hint}</small></span></label>`;
    return `<a class="back" href="#library">‹ Library</a><header class="top"><h1>Settings</h1></header>
      <section class="card wins"><h2>Wins</h2>
        <div class="row between stats"><div><b>${doneToday}</b><small>today</small></div><div><b>${doneWeek}</b><small>this week</small></div><div><b>${state.log.length}</b><small>all time</small></div></div>
        <button class="btn ghost full" data-a="wrap">🌙 Wrap up the day</button></section>

      <section class="card"><h2>How it feels</h2>
        <label class="toggle"><input type="checkbox" ${isLowSpoon() ? 'checked' : ''} data-change="lowspoon"><span><strong>Lighter day</strong><br><small>Fewer, easier things today; the most urgent one stays. Resets tomorrow.</small></span></label>
        ${tog('justOne', 'Just one thing', 'Today shows only the single next step.')}
        ${tog('readable', 'Easier reading', 'Bigger text and more spacing.')}
        <label class="field inline">Tone<select data-change="set" data-key="tone">
          ${['gentle', 'direct', 'playful'].map(t => `<option value="${t}" ${st.tone === t ? 'selected' : ''}>${cap(t)}</option>`).join('')}</select></label>
      </section>

      <section class="card"><h2>Your day</h2>
        <p class="tiny">Sensible defaults are already set. Change them only if you want to.</p>
        ${timeIn('dayStart', 'Day starts')}${timeIn('dayEnd', 'Day ends')}
        ${timeIn('peakStart', '⚡ Best focus from')}${timeIn('peakEnd', '⚡ Best focus until')}
        ${timeIn('dipStart', '🪶 Energy dip from')}${timeIn('dipEnd', '🪶 Energy dip until')}
        ${numIn('buffer', 'Break between tasks (min)', 0, 60, 5)}
        ${numIn('maxFocus', 'Max task time per day (min)', 30, 720, 15)}
        ${numIn('maxTasks', 'Max tasks per day', 1, 20, 1)}
        <p class="tiny">⏱️ ${m.n >= 3 ? `You usually take <strong>${m.value}×</strong> your estimates (learned from ${m.n} timed tasks). Plans include this automatically.` : `After you time a few tasks with ▶ Start, I’ll learn how long things really take you.`}</p>
      </section>

      <section class="card"><h2>✨ AI helper <span class="badge">optional</span></h2>
        <p class="tiny">Turns a messy brain dump into draft projects and steps. Nothing is added until you review it.</p>
        <label class="toggle"><input type="checkbox" ${state.ai?.enabled ? 'checked' : ''} data-change="ai-enable"><span><strong>Use the AI helper</strong><br><small>Off means fully offline, exactly like before.</small></span></label>
        ${state.ai?.enabled ? (state.ai.key
          ? `<p>🔑 API key saved on this phone (ending …${esc(state.ai.key.slice(-4))}). <button class="btn small ghost danger" data-a="ai-forget">Remove key</button></p>`
          : `<label class="field">Your Claude API key<input type="password" autocomplete="off" spellcheck="false" placeholder="sk-ant-…" data-change="ai-key"></label>
             <p class="tiny">Create one at console.anthropic.com → API keys. Set a monthly spend limit there too.</p>`) : ''}
        <p class="tiny">🔒 Only the brain-dump text you choose to send goes to Anthropic (model: Claude Sonnet 5.5). Your tasks, calendar and history stay on this phone. Your key is stored only here and is left out of backups.</p>
        ${state.ai?.inTok ? `<p class="tiny">💷 Used so far: about $${aiCost().toFixed(3)} (estimate).</p>` : ''}
      </section>

      <section class="card"><h2>Your data</h2>
        <p class="tiny">🔒 Everything is stored only on this device. No account, no servers, no AI. Back it up now and then.</p>
        <div class="row wrap">
          <button class="btn small" data-a="export">Save a backup</button>
          <label class="btn small">Restore a backup<input type="file" accept="application/json,.json" hidden data-change="import"></label>
          <button class="btn small danger" data-a="reset">Erase everything</button>
        </div></section>
      <p class="tiny center muted">NeuroPlan v0.1 (offline)</p>`;
  }

  // Starting something new: the user always builds their own list of steps.
  const THINK = [
    'What do I need to find out first?',
    'Is there anything I need to find, print or gather?',
    'Do I need to contact anyone? (call, email, message)',
    'Do I need to go somewhere?',
    'Is there anything to fill in, sign or pay?',
    'Will I have to wait for anything? (post, a reply, processing)',
    'How will I know it’s completely done?',
  ];
  function startDraft(title) {
    state.draft = { title: cap(title), steps: [], deadline: null };
    ui.ask = null; save(); go('new');
    setTimeout(() => $('#gq')?.focus(), 60);
  }

  function vNew() {
    if (state.draft) return vGuided();
    return `<a class="back" href="#today">‹ Back</a><header class="top"><h1>What do you want to get done?</h1></header>
      <form data-form="start" class="stack card"><label class="sr" for="nt">What do you want to get done?</label>
        <input id="nt" name="text" placeholder="e.g. apply for a job" autocomplete="off" required>
        <button class="btn primary">Next: break it into steps</button></form>
      <p class="tiny center">Tip: tap the 🎤 on your keyboard to talk instead of type.</p>`;
  }

  function vGuided() {
    const d = state.draft, last = d.steps[d.steps.length - 1];
    const q = ui.ask || (!last ? 'What’s the very first physical thing you’d do?'
      : last.kind === 'wait' ? 'What do you do once the waiting is over?' : `What comes after “${last.t}”?`);
    const hint = ui.ask ? 'Write the step this question brings to mind.'
      : !last ? 'Tiny is good. “Open laptop” or “find the letter” counts.' : 'If that’s everything, tap “Done. Make my plan”.';
    const chips = (name, vals, cur, lab) => `<fieldset class="chips"><legend class="tiny">${lab}</legend>${vals.map(([v, l]) => `<label class="chip"><input type="radio" name="${name}" value="${v}" ${String(cur) === String(v) ? 'checked' : ''}>${l}</label>`).join('')}</fieldset>`;
    const n = d.steps.length;
    return `<a class="back" href="#" data-a="g-cancel">‹ Cancel</a>
      <header class="top"><h1>Break down “${esc(d.title)}”</h1><button class="btn small" data-a="g-rename">Rename</button></header>
      <p class="muted">You decide the steps. Small ones are easier to start.</p>
      ${n ? `<ol class="draft">${d.steps.map((s, i) => `<li>
          <div class="grow" data-a="g-edit" data-i="${i}" role="button" tabindex="0">${s.kind === 'wait' ? '⏳ ' : ''}${esc(s.t)} <span class="tiny">${s.kind === 'wait' ? `${s.days} days` : `${fmtDur(s.m)} · ${ENERGY_SHORT[s.e || 'med']}`}</span></div>
          <div class="ord"><button data-a="g-up" data-i="${i}" aria-label="Move up">↑</button><button data-a="g-down" data-i="${i}" aria-label="Move down">↓</button></div>
          <button class="btn small ghost" data-a="g-rm" data-i="${i}" aria-label="Remove ${esc(s.t)}">✕</button></li>`).join('')}</ol>
        <p class="tiny">Tap a step to change it. Use the arrows to reorder.</p>` : ''}
      <form data-form="gstep" class="card stack">
        <label for="gq"><strong>${esc(q)}</strong><br><span class="tiny">${esc(hint)}</span></label>
        <input id="gq" name="t" autocomplete="off" required placeholder="Step ${n + 1}">
        ${chips('m', [[5, '5 min'], [15, '15 min'], [30, '30 min'], [60, '1 hour'], [120, '2 hours']], 15, 'About how long?')}
        ${chips('e', [['low', '🪶 Easy'], ['med', '🔋 Medium'], ['high', '⚡ Hard focus']], 'med', 'How much brain power?')}
        <button class="btn primary">Add step</button>
      </form>
      <details class="card soft"><summary>🤔 Stuck? Questions that help</summary>
        <p class="tiny">Tap one to answer it as your next step.</p>
        <div class="chips">${THINK.map((t, i) => `<button class="chip" data-a="g-ask" data-i="${i}">${esc(t)}</button>`).join('')}</div></details>
      <details class="card"><summary>📝 Write several steps at once</summary>
        <form data-form="gmulti" class="stack"><label for="gm" class="tiny">One step per line. You can adjust times after.</label>
        <textarea id="gm" name="text" rows="5" placeholder="find the letter&#10;check what they need&#10;fill in the form"></textarea>
        <button class="btn">Add these steps</button></form></details>
      <button class="btn small" data-a="g-wait">⏳ Add a waiting period (post, replies…)</button>
      <label class="field">Deadline <span class="muted">(optional)</span><input type="date" value="${esc(d.deadline || '')}" data-change="g-deadline"></label>
      <button class="btn primary big full" data-a="g-finish" ${n ? '' : 'disabled'}>Done. Make my plan${n ? ` (${n} step${n > 1 ? 's' : ''})` : ''}</button>
      ${n ? '' : `<div class="row wrap center"><button class="btn small ghost" data-a="as-task">It’s just one small thing: add as a task</button>
        <button class="btn small ghost" data-a="to-inbox">Save to inbox for later</button></div>`}`;
  }

  // ---------- focus timer ----------
  let tick = null, wakeLock = null;
  const elapsed = f => (f.pausedAt || Date.now()) - f.start - (f.paused || 0);
  function renderFocus() {
    const el = $('#focus'), f = state.focus, st = f && S(f.id);
    if (!f || !st) { el.hidden = true; clearInterval(tick); tick = null; releaseWake(); return; }
    el.hidden = false;
    if (!el.dataset.for || el.dataset.for !== f.id + (f.mvv ? 'm' : '')) {
      el.dataset.for = f.id + (f.mvv ? 'm' : '');
      el.innerHTML = `<div class="focus-wrap" role="dialog" aria-modal="true" aria-labelledby="ftitle">
        <p class="eyebrow">Focus</p><h2 id="ftitle">${esc(st.title)}</h2>
        ${f.mvv && st.mvv ? `<p class="card soft">Minimum version: <strong>${esc(st.mvv)}</strong>. Doing just that counts.</p>` : ''}
        ${st.starter ? `<p class="starter">Start with: <strong>${esc(st.starter)}</strong></p>` : ''}
        <svg class="ring" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="52" class="track"/><circle cx="60" cy="60" r="52" class="prog" id="fring"/></svg>
        <p class="ftime" id="ftime" aria-live="off"></p>
        <p class="muted center" id="fmsg" aria-live="polite"></p>
        <div class="row center"><button class="btn" data-a="f-pause" id="fpause">Pause</button><button class="btn" data-a="f-add">+5 min</button></div>
        <button class="btn primary big full" data-a="f-done">✓ Done</button>
        <button class="btn ghost full" data-a="f-stop">Stop for now</button></div>`;
    }
    updateFocus();
    if (!tick) tick = setInterval(updateFocus, 1000);
    requestWake();
  }
  function updateFocus() {
    const f = state.focus; if (!f) return;
    const total = f.planned * 60, el = Math.floor(elapsed(f) / 1000), left = total - el;
    const a = Math.abs(left), txt = `${left < 0 ? '+' : ''}${Math.floor(a / 60)}:${pad(a % 60)}`;
    const t = $('#ftime'); if (t) t.textContent = txt;
    const ring = $('#fring');
    if (ring) { const c = 2 * Math.PI * 52; ring.style.strokeDasharray = c; ring.style.strokeDashoffset = c * Math.min(1, el / total); ring.classList.toggle('over', left < 0); }
    const msg = $('#fmsg');
    if (msg) msg.textContent = f.pausedAt ? 'Paused. Take your time.' : left < 0 ? 'Time’s up. Finish up, or add 5 minutes. No rush.' : el > total / 2 ? 'Past halfway.' : el < 60 ? 'Just start. Messy is fine.' : '';
    const pb = $('#fpause'); if (pb) pb.textContent = f.pausedAt ? 'Resume' : 'Pause';
    if (left <= 0 && !f.buzzed) { f.buzzed = true; save(); try { navigator.vibrate && navigator.vibrate([200, 100, 200]); } catch { } }
  }
  async function requestWake() { try { if (!wakeLock && 'wakeLock' in navigator && document.visibilityState === 'visible') { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); } } catch { } }
  function releaseWake() { try { wakeLock && wakeLock.release(); } catch { } wakeLock = null; }
  function startFocus(id, mvv) {
    const st = S(id); if (!st) return;
    state.focus = { id, start: Date.now(), paused: 0, pausedAt: null, planned: round5((st.minutes || 15) * multiplier().value), mvv: !!mvv };
    ui.prefer = null; closeSheet(); save(); render();
  }

  // ---------- actions ----------
  function completeStep(id, actualMin) {
    const st = S(id); if (!st || st.done) return;
    snapshot();
    st.done = true; st.doneAt = Date.now();
    if (actualMin >= 1 && st.minutes) state.history.push({ est: st.minutes, actual: Math.round(actualMin) });
    state.log.push({ id, title: st.title, at: Date.now() });
    if (state.focus && state.focus.id === id) state.focus = null;
    if (ui.prefer === id) ui.prefer = null;
    normalize(); save(); render();
    const p = P(st.projectId);
    toast(p && p.status === 'done' ? `🎉 “${p.title}” is finished!` : say('done'), true);
    try { navigator.vibrate && navigator.vibrate(40); } catch { }
  }
  function moveStep(id, until, msg) {
    const st = S(id); if (!st) return;
    snapshot();
    st.notBefore = until; st.skips = (st.skips || 0) + 1; delete st.pinAt;
    if (ui.prefer === id) ui.prefer = null;
    save(); closeSheet(); render(); toast(msg || say('moved'), true);
  }
  function toTomorrow() { return atTime(addDays(Date.now(), 1), state.settings.dayStart); }
  function splitLines(text) { return String(text || '').split(/[\n;,]+/).map(s => s.replace(/^[-*•\s]+/, '').trim()).filter(Boolean); }

  const actions = {
    nav: d => go(d.v),
    start: d => startDraft(d.text),
    newproj: () => { state.draft = null; save(); go('new'); },
    capture: () => openCapture(),
    open: d => go('project/' + d.id),
    'as-task': () => {
      snapshot();
      state.steps.push(newStep({ title: state.draft.title }));
      state.draft = null; save(); go('today'); toast('Added as a 15-minute task. Tap it to change details.', true);
    },
    'to-inbox': () => { state.inbox.push({ id: uid(), text: state.draft.title, at: Date.now() }); state.draft = null; save(); go('inbox'); toast('Saved to your inbox.'); },
    'g-cancel': (d, el, e) => {
      e.preventDefault();
      if (state.draft.steps.length && !confirm('Throw away this list of steps?')) return;
      state.draft = null; save(); go('today');
    },
    'g-rm': d => { state.draft.steps.splice(+d.i, 1); save(); render(); },
    'g-up': d => gMove(+d.i, -1),
    'g-down': d => gMove(+d.i, 1),
    'g-ask': d => { ui.ask = THINK[+d.i]; render(); setTimeout(() => { const i = $('#gq'); i?.scrollIntoView({ block: 'center' }); i?.focus(); }, 30); },
    'g-rename': () => openSheet(`<h2>Rename</h2><form data-form="grename" class="stack"><input name="t" value="${esc(state.draft.title)}" required><button class="btn primary">Save</button></form>`),
    'g-edit': d => {
      const s = state.draft.steps[+d.i];
      openSheet(`<h2>Change step</h2><form data-form="gedit" class="stack"><input type="hidden" name="i" value="${d.i}">
        <label class="field">${s.kind === 'wait' ? 'Waiting for' : 'Step'}<input name="t" value="${esc(s.t)}" required></label>
        ${s.kind === 'wait' ? `<label class="field">About how many days?<input name="days" type="number" min="1" max="365" value="${esc(s.days)}"></label>`
          : `<label class="field">About how long?<select name="m">${MINUTES.map(m => `<option value="${m}" ${m === s.m ? 'selected' : ''}>${fmtDur(m)}</option>`).join('')}</select></label>
        <fieldset class="chips"><legend class="tiny">Brain power needed</legend>${Object.entries(ENERGY).map(([k, l]) => `<label class="chip"><input type="radio" name="e" value="${k}" ${(s.e || 'med') === k ? 'checked' : ''}>${l}</label>`).join('')}</fieldset>`}
        <button class="btn primary">Save</button></form>`);
    },
    'g-wait': () => openSheet(`<h2>Add a waiting period</h2><p class="muted">Like waiting for post, a reply, or processing. I’ll keep track of it so you don’t have to.</p>
      <form data-form="gwait" class="stack"><label class="field">Waiting for…<input name="t" required placeholder="e.g. reply from the office"></label>
      <label class="field">About how many days?<input name="days" type="number" min="1" max="365" value="7" inputmode="numeric"></label>
      <button class="btn primary">Add</button></form>`),
    'g-finish': () => {
      const d = state.draft; if (!d || !d.steps.length) return;
      snapshot();
      const p = createProject(d.title, d.steps, { deadline: d.deadline || null });
      state.draft = null; save(); go('project/' + p.id); toast('Your plan is ready. 🌱 Tap any step to add a 2-minute starter.', true);
    },
    focus: d => startFocus(d.id),
    openfocus: () => renderFocus(),
    done: d => completeStep(d.id, state.focus && state.focus.id === d.id ? elapsed(state.focus) / MIN : 0),
    cant: d => openNotNow(d.id),
    'cant-old': d => {
      const st = S(d.id);
      openSheet(`<h2>That’s okay.</h2><p class="muted">What would help right now?</p>
        ${st.skips >= 2 ? `<p class="card soft tiny">This one has been moved a few times. That usually means it’s too big or unclear, not that you’re lazy. Making it smaller often helps.</p>` : ''}
        <div class="stack">
          <button class="btn full" data-a="cant-small" data-id="${st.id}">🔍 Make it smaller</button>
          ${st.mvv ? `<button class="btn full" data-a="cant-mvv" data-id="${st.id}">✂️ Do the minimum version: “${esc(st.mvv)}”</button>` : ''}
          <button class="btn full" data-a="cant-easier" data-id="${st.id}">🪶 Give me something easier</button>
          <button class="btn full" data-a="cant-later" data-id="${st.id}">⏰ Later today</button>
          <button class="btn full" data-a="cant-tomorrow" data-id="${st.id}">🌙 Tomorrow</button>
          ${st.projectId ? `<button class="btn full ghost" data-a="park" data-id="${st.projectId}">🅿️ Park this whole project for now</button>` : ''}
        </div>`);
    },
    'cant-small': d => openSplit(d.id),
    'cant-mvv': d => startFocus(d.id, true),
    'cant-later': d => moveStep(d.id, Date.now() + 2 * 3600e3),
    'cant-tomorrow': d => moveStep(d.id, toTomorrow()),
    'cant-easier': d => {
      const alt = state.steps.find(s => s.id !== d.id && s.energy === 'low' && isAvailable(s));
      const cur = S(d.id); snapshot(); cur.notBefore = Date.now() + 3600e3; cur.skips = (cur.skips || 0) + 1; delete cur.pinAt;
      ui.prefer = alt ? alt.id : null; save(); closeSheet(); render();
      toast(alt ? `Here’s something lighter: “${alt.title}”` : 'Nothing lighter is ready right now. Maybe a short break? 🌿', !!alt || true);
    },
    lowspoon: () => { state.settings.lowSpoonDay = isLowSpoon() ? null : dayKey(Date.now()); save(); render(); toast(isLowSpoon() ? 'Lighter day: fewer, easier things. The most urgent one stays.' : 'Back to a normal day.'); },
    toggle: d => {
      const st = S(d.id); if (!st) return;
      if (!st.done) return completeStep(st.id, 0);
      snapshot(); st.done = false; delete st.doneAt;
      state.log = state.log.filter(l => l.id !== st.id);
      const p = P(st.projectId); if (p && p.status === 'done') p.status = 'active';
      save(); render();
    },
    edit: d => openEdit(d.id),
    nn: d => {
      const st = S(d.id); if (!st) return;
      const r = d.r;
      if (r === 'tired') { noteReason(st, r); return actions['cant-easier'](d); }
      if (r === 'howto' || r === 'dread') return openKit(st.id, r);
      if (r === 'came') { noteReason(st, r); save(); return actions.cameup(); }
      if (r === 'notime') {
        snapshot(); noteReason(st, r); st.notBefore = Date.now() + 2 * 3600e3; st.skips = (st.skips || 0) + 1; delete st.pinAt; save(); render();
        return openQuick(15, `Moved “${st.title}” to later.`);
      }
      if (r === 'first') return openSheet(`<h2>What do you need first?</h2><form data-form="nnfirst" class="stack"><input type="hidden" name="id" value="${st.id}">
        <input name="t" required placeholder="e.g. find my insurance number"><button class="btn primary">Add it before this step</button></form>`);
      if (r === 'waiting') return openSheet(`<h2>Waiting on what?</h2><form data-form="nnwait" class="stack"><input type="hidden" name="id" value="${st.id}">
        <input name="t" required placeholder="e.g. a reply from the bank">
        <label class="field">Ask me again in how many days?<input name="days" type="number" min="1" max="60" value="5" inputmode="numeric"></label>
        <button class="btn primary">Save</button></form>`);
    },
    kit: d => openKit(d.id, d.r || 'howto'),
    'kit-open': d => showKit(d.id),
    'kit-start': d => { const st = S(d.id); if (!st || !st.kit) return; snapshot(); st.starter = st.kit.first; save(); closeSheet(); ui.prefer = st.id; startFocus(st.id); },
    letgo: d => {
      const st = S(d.id); if (!st) return; snapshot();
      state.notDoing.push({ id: uid(), text: st.title, at: Date.now() });
      state.steps = state.steps.filter(x => x.id !== st.id);
      if (st.projectId) stepsOf(st.projectId).forEach((x, i) => x.order = i);
      save(); closeSheet(); render(); toast('Let go. That’s a decision, not a failure.', true);
    },
    'rem-yes': d => { const r = state.reminders.find(x => x.id === d.id); if (!r) return; snapshot(); r.done = true; save(); render(); toast('Good. One less thing to track.', true); },
    'rem-no': d => {
      const r = state.reminders.find(x => x.id === d.id); if (!r) return; snapshot(); r.done = true;
      const st = newStep({ title: cap(r.ifNot), minutes: 15 }); state.steps.push(st); save(); render();
      toast(`Added to your plan: ${st.title}`, true);
    },
    'confirm-open': () => openConfirm(),
    'conf-yes': d => {
      const c = state.confirm.find(x => x.id === d.id); if (!c) return; snapshot();
      if (c.type === 'event') { const s0 = atTime(parseDay(c.date), c.time); state.busy.push({ id: uid(), title: c.title, s: s0, e: s0 + c.dur * MIN, kind: 'event', protect: false }); }
      if (c.type === 'deadline') { const p = P(c.projectId); if (p) p.deadline = c.deadline; }
      state.confirm = state.confirm.filter(x => x !== c); save(); render(); openConfirm(); toast('Added. Your plan moved around it.', true);
    },
    'conf-no': d => {
      const c = state.confirm.find(x => x.id === d.id); if (!c) return; snapshot();
      state.confirm = state.confirm.filter(x => x !== c);
      state.inbox.push({ id: uid(), text: c.source || c.title, at: Date.now(), q: 'This didn’t look right. What did you mean?' });
      save(); render(); openConfirm(); toast('Okay, it’s in your inbox to sort later.', true);
    },
    'g-ok': d => { const x = d.k === 'step' ? S(d.id) : state.reminders.find(r => r.id === d.id); if (x) { delete x.assumed; save(); render(); } },
    'g-rm': d => { snapshot(); if (d.k === 'step') state.steps = state.steps.filter(s => s.id !== d.id); else state.reminders = state.reminders.filter(r => r.id !== d.id); save(); render(); toast('Removed.', true); },
    'note-rm': d => { snapshot(); state.notes = state.notes.filter(n => n.id !== d.id); save(); render(); toast('Removed.', true); },
    'log-undo': d => { const l = state.aiLog.find(x => x.id === d.id); if (!l) return; snapshot(); undoLog(l); save(); render(); toast('Undone.', true); },
    checkin: d => {
      const k = dayKey(Date.now());
      state.checkin = { day: k, level: d.l };
      state.settings.lowSpoonDay = d.l === 'low' ? k : (state.settings.lowSpoonDay === k ? null : state.settings.lowSpoonDay);
      save(); render();
      toast({ good: 'Nice. Hard things go in your best hours. ⚡', ok: 'Got it. A bit less on today’s plan. 🔋', low: 'Okay. Only small, easy steps today. Be kind to yourself. 🪫' }[d.l]);
    },
    'checkin-redo': () => { state.checkin = null; if (isLowSpoon()) state.settings.lowSpoonDay = null; save(); render(); },
    'brief-hide': () => { if (state.checkin) state.checkin.hidden = true; save(); render(); },
    'qw-open': () => openQuick(0),
    qw: d => openQuick(+d.m),
    'qw-start': d => { ui.prefer = d.id; closeSheet(); startFocus(d.id); },
    'qw-inbox': () => { closeSheet(); go('inbox'); },
    cameup: () => openSheet(`<h2>Something came up. That’s okay.</h2>
      <p class="muted">How much of your time does it take? I’ll move your plan around it. Nothing gets lost.</p>
      <div class="stack">${[[30, '30 minutes'], [60, '1 hour'], [120, '2 hours'], ['rest', 'The rest of today']].map(([m, l]) => `<button class="btn full" data-a="cameup-go" data-m="${m}">${l}</button>`).join('')}</div>
      <p class="tiny">Need to remember the new thing? Use ＋ after this.</p>`),
    'cameup-go': d => {
      const now = Date.now(), s0 = Math.floor(now / 3e5) * 3e5;
      const end = d.m === 'rest' ? Math.max(atTime(now, state.settings.dayEnd), now + 30 * MIN) : now + (+d.m) * MIN;
      snapshot();
      state.busy.push({ id: uid(), title: 'Something came up', weekly: false, s: s0, e: end, cameUp: true });
      let moved = 0;
      for (const st of state.steps) if (!st.done && st.pinAt && st.pinAt < end && st.pinAt + (st.pinDur || 15) * MIN > s0) { delete st.pinAt; moved++; }
      if (state.focus) state.focus = null;
      save(); closeSheet(); render();
      toast(moved ? `Plan moved. ${moved} thing${moved > 1 ? 's' : ''} you put in your calendar moved too, so update ${moved > 1 ? 'them' : 'it'} there.` : 'Plan moved around it. Nothing is lost. 🌿', true);
    },
    'cal-one': d => openCal(d.id),
    'cal-file': d => {
      const it = plan.byId[d.id]; if (!it) return;
      saveICS([it], `neuroplan-${dayKey(it.s)}.ics`); pinItems([it]); closeSheet(); render();
      toast('Calendar file saved. Open it to add it to your calendar. 📌 Time fixed.', true);
    },
    'cal-g': d => { const it = plan.byId[d.id]; if (it) { pinItems([it]); setTimeout(() => { closeSheet(); render(); }, 50); } },
    'cal-day': () => {
      const now = Date.now(), k = dayKey(now);
      const its = plan.items.filter(i => dayKey(i.s) === k && !i.tentative && !i.pinned && i.s > now);
      if (!its.length) return;
      saveICS(its, `neuroplan-today-${k}.ics`); pinItems(its); render();
      toast(`Saved ${its.length} event${its.length > 1 ? 's' : ''}. Open the file to add them to your calendar. 📌`, true);
    },
    unpin: d => { const st = S(d.id); if (!st) return; snapshot(); delete st.pinAt; delete st.pinDur; save(); closeSheet(); render(); toast('NeuroPlan can move it again. Remember to remove it from your calendar.', true); },
    up: d => reorder(d.id, -1),
    down: d => reorder(d.id, 1),
    waitdone: d => { const st = S(d.id); snapshot(); st.done = true; st.doneAt = Date.now(); save(); render(); toast('Great, the waiting is over. Next step is ready.', true); },
    waitmore: d => { const st = S(d.id); snapshot(); st.waitDays = (st.waitDays || 7) + 7; save(); render(); toast('Okay, I’ll check again in a week.', true); },
    addwait: d => openSheet(`<h2>Add a waiting period</h2>
      <form data-form="addwait" class="stack" data-id="${d.id}"><label class="field">Waiting for…<input name="t" required placeholder="e.g. letter to arrive"></label>
      <label class="field">About how many days?<input name="days" type="number" min="1" max="365" value="7" inputmode="numeric"></label>
      <button class="btn primary">Add</button></form>`),
    park: d => { const p = P(d.id); snapshot(); p.status = 'parked'; save(); closeSheet(); render(); toast('Parked. It’ll be here when you’re ready. No guilt.', true); },
    unpark: d => { P(d.id).status = 'active'; save(); render(); },
    rename: d => openSheet(`<h2>Rename</h2><form data-form="rename" class="stack" data-id="${d.id}"><input name="t" value="${esc(P(d.id).title)}" required><button class="btn primary">Save</button></form>`),
    delproj: d => {
      if (!confirm('Delete this project and all its steps?')) return;
      snapshot();
      state.projects = state.projects.filter(p => p.id !== d.id);
      state.steps = state.steps.filter(s => s.projectId !== d.id);
      save(); go('library'); toast('Deleted.', true);
    },
    delstep: d => { snapshot(); const st = S(d.id); state.steps = state.steps.filter(s => s.id !== d.id); if (st.projectId) stepsOf(st.projectId).forEach((s, i) => s.order = i); save(); closeSheet(); render(); toast('Step deleted.', true); },
    split: d => openSplit(d.id),
    'in-plan': d => { const i = state.inbox.find(x => x.id === d.id); state.inbox = state.inbox.filter(x => x !== i); startDraft(i.text); },
    'in-task': d => { const i = state.inbox.find(x => x.id === d.id); snapshot(); state.inbox = state.inbox.filter(x => x !== i); state.steps.push(newStep({ title: cap(i.text) })); save(); render(); toast('Added as a 15-minute task.', true); },
    'in-not': d => { const i = state.inbox.find(x => x.id === d.id); snapshot(); state.inbox = state.inbox.filter(x => x !== i); state.notDoing.push(i); save(); render(); toast('Consciously not doing it. That’s a decision, not a failure.', true); },
    'in-del': d => { snapshot(); state.inbox = state.inbox.filter(x => x.id !== d.id); save(); render(); toast('Deleted.', true); },
    'in-restore': d => { const i = state.notDoing.find(x => x.id === d.id); state.notDoing = state.notDoing.filter(x => x !== i); state.inbox.push(i); save(); render(); },
    'busy-add': () => openBusy(),
    'busy-edit': d => openBusy(d.id),
    'busy-list': () => openSheet(`<h2>Busy &amp; protected time</h2>
      <p class="tiny">Protected time (🌿) is for meals and rest. Tasks never go there.</p>
      <ul class="plain">${state.busy.map(b => `<li class="row between"><span>${b.protect ? '🌿' : '📌'} ${esc(b.title)} <span class="tiny">${b.weekly ? `${b.days.length === 7 ? 'every day' : b.days.map(x => WD[x]).join(', ')} ${b.start}–${b.end}` : `${fmtDay(b.s)} ${fmtTime(b.s)}–${fmtTime(b.e)}`}${b.source === 'ics' ? ' · imported' : ''}</span></span>
        <button class="btn small ghost" data-a="busy-edit" data-id="${b.id}">Edit</button></li>`).join('')}</ul>
      ${state.busy.some(b => b.source === 'ics') ? `<button class="btn small" data-a="ics-clear">Remove imported calendar events</button>` : ''}
      <button class="btn primary full" data-a="busy-add">+ Add busy or protected time</button>`),
    'busy-del': d => { snapshot(); state.busy = state.busy.filter(b => b.id !== d.id); save(); closeSheet(); render(); toast('Removed.', true); },
    'ics-clear': () => { snapshot(); state.busy = state.busy.filter(b => b.source !== 'ics'); save(); closeSheet(); render(); toast('Imported events removed.', true); },
    moredays: () => { ui.weekDays = plan.days.length; render(); },
    wrap: () => {
      const todayK = dayKey(Date.now()), done = state.log.filter(l => dayKey(l.at) === todayK);
      openSheet(`<h2>Wrapping up today</h2>
        ${done.length ? `<p>You finished <strong>${done.length}</strong> thing${done.length > 1 ? 's' : ''} today:</p><ul class="plain">${done.map(l => `<li>✓ ${esc(l.title)}</li>`).join('')}</ul>`
          : `<p>You got through today. Some days are like that, and that’s okay.</p>`}
        <p class="muted">Anything unfinished moves forward on its own. You don’t need to do anything.</p>
        <form data-form="wrap" class="stack"><label for="wr">Anything still buzzing in your head? Drop it here and let it go for tonight.</label>
        <textarea id="wr" name="text" rows="3"></textarea><button class="btn primary">Close the day</button></form>`);
    },
    export: () => {
      const blob = new Blob([JSON.stringify({ ...state, ai: { ...state.ai, key: '' } }, null, 2)], { type: 'application/json' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `neuroplan-backup-${dayKey(Date.now())}.json`;
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      toast('Backup saved to your downloads.');
    },
    reset: () => { if (confirm('Erase everything on this device? This can’t be undone unless you have a backup.')) { localStorage.removeItem(KEY); state = defaults(); go('today'); } },
    'f-pause': () => { const f = state.focus; if (f.pausedAt) { f.paused += Date.now() - f.pausedAt; f.pausedAt = null; } else f.pausedAt = Date.now(); save(); updateFocus(); },
    'f-add': () => { state.focus.planned += 5; state.focus.buzzed = false; save(); updateFocus(); },
    'f-done': () => completeStep(state.focus.id, elapsed(state.focus) / MIN),
    'f-stop': () => { state.focus = null; save(); render(); toast('Stopped. Whatever you did still counts.'); },
    'sheet-close': () => closeSheet(),
    undo: () => { if (!undoSnap) return; state = JSON.parse(undoSnap); undoSnap = null; save(); render(); hideToast(); },
  };

  function gMove(i, dir) {
    const a = state.draft.steps, j = i + dir;
    if (j < 0 || j >= a.length) return;
    [a[i], a[j]] = [a[j], a[i]]; save(); render();
  }
  function reorder(id, dir) {
    const st = S(id), list = stepsOf(st.projectId), i = list.indexOf(st), j = i + dir;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    list.forEach((s, k) => s.order = k);
    save(); render();
  }

  const forms = {
    start: fd => startDraft(String(fd.get('text') || '')),
    gstep: fd => { state.draft.steps.push({ t: cap(fd.get('t')), m: +fd.get('m') || 15, e: fd.get('e') || 'med' }); ui.ask = null; save(); render(); setTimeout(() => $('#gq')?.focus(), 30); },
    gmulti: fd => {
      const lines = String(fd.get('text') || '').split(/\n+/).map(x => x.replace(/^\s*(\d+[.)]|[-*•])\s*/, '').trim()).filter(Boolean);
      if (!lines.length) return;
      lines.forEach(t => state.draft.steps.push({ t: cap(t), m: 15, e: 'med' }));
      save(); render(); toast(`Added ${lines.length} step${lines.length > 1 ? 's' : ''}.`);
    },
    gwait: fd => { state.draft.steps.push({ kind: 'wait', t: cap(fd.get('t')), days: Math.max(1, +fd.get('days') || 7) }); save(); closeSheet(); render(); },
    grename: fd => { state.draft.title = cap(fd.get('t')); save(); closeSheet(); render(); },
    gedit: fd => {
      const s = state.draft.steps[+fd.get('i')]; if (!s) return;
      s.t = cap(fd.get('t')) || s.t;
      if (s.kind === 'wait') s.days = Math.max(1, +fd.get('days') || 7); else { s.m = +fd.get('m') || 15; s.e = fd.get('e') || 'med'; }
      save(); closeSheet(); render();
    },
    addstep: (fd, f) => {
      const p = P(f.dataset.id); snapshot();
      state.steps.push(newStep({ projectId: p.id, title: cap(fd.get('t')), order: stepsOf(p.id).length }));
      if (p.status === 'done') p.status = 'active';
      save(); render(); setTimeout(() => $('#addStep')?.focus(), 30);
    },
    addwait: (fd, f) => {
      const p = P(f.dataset.id); snapshot();
      state.steps.push(newStep({ projectId: p.id, kind: 'wait', title: cap(fd.get('t')), waitDays: Math.max(1, +fd.get('days') || 7), order: stepsOf(p.id).length }));
      if (p.status === 'done') p.status = 'active';
      save(); closeSheet(); render();
    },
    rename: (fd, f) => { P(f.dataset.id).title = cap(fd.get('t')); save(); closeSheet(); render(); },
    dump: fd => {
      const items = splitLines(fd.get('text'));
      if (!items.length) return;
      items.forEach(t => state.inbox.push({ id: uid(), text: cap(t), at: Date.now() }));
      ui.dumpText = ''; save(); render(); toast(`${items.length} thing${items.length > 1 ? 's' : ''} out of your head and into the inbox.`);
    },
    capture: (fd, f) => {
      const text = String(fd.get('text') || '').trim(); if (!text) return;
      if (f.dataset.mode === 'plan') { closeSheet(); startDraft(splitLines(text)[0] || text); return; }
      closeSheet(); captureText(text);
    },
    nnfirst: fd => {
      const st = S(fd.get('id')); if (!st) return; snapshot(); noteReason(st, 'first');
      const t = cap(fd.get('t'));
      if (st.projectId) {
        const list = stepsOf(st.projectId), i = list.indexOf(st);
        list.splice(i, 0, newStep({ projectId: st.projectId, title: t, minutes: 15 }));
        state.steps.push(list[i]); list.forEach((x, k) => x.order = k);
      } else { state.steps.push(newStep({ title: t, minutes: 15 })); st.notBefore = Date.now() + DAY / 2; }
      st.skips = (st.skips || 0) + 1; delete st.pinAt; if (ui.prefer === st.id) ui.prefer = null;
      save(); closeSheet(); render(); toast(`Added first: ${t}`, true);
    },
    nnwait: fd => {
      const st = S(fd.get('id')); if (!st) return; snapshot(); noteReason(st, 'waiting');
      const days = Math.min(60, Math.max(1, +fd.get('days') || 5)), what = String(fd.get('t') || '').trim();
      const on = dayKey(addDays(Date.now(), days));
      state.reminders.push({ id: uid(), ask: `Has this arrived: ${what}?`, ifNot: `Follow up on ${what}`, on, created: Date.now() });
      st.notBefore = atTime(parseDay(on), state.settings.dayStart); delete st.pinAt; if (ui.prefer === st.id) ui.prefer = null;
      save(); closeSheet(); render(); toast(`Okay. I’ll ask you on ${fmtDay(parseDay(on))}.`, true);
    },
    step: fd => {
      const st = S(fd.get('id')); if (!st) return;
      snapshot();
      st.title = cap(fd.get('title')) || st.title;
      if (st.kind === 'wait') st.waitDays = Math.max(1, +fd.get('waitDays') || 7);
      else {
        st.minutes = +fd.get('minutes') || 15; st.energy = fd.get('energy') || 'med'; st.context = fd.get('context') || '';
        st.starter = String(fd.get('starter') || '').trim(); st.mvv = String(fd.get('mvv') || '').trim();
        if (!st.projectId) st.deadline = fd.get('deadline') || null;
      }
      save(); closeSheet(); render(); toast('Saved.', true);
    },
    split: fd => {
      const st = S(fd.get('id')); if (!st) return;
      const titles = fd.getAll('t').map(x => cap(x)).filter(Boolean);
      if (!titles.length) return;
      snapshot();
      const each = round5((st.minutes || 15) / titles.length);
      const base = { minutes: each, energy: st.energy, context: st.context };
      if (st.projectId) {
        const list = stepsOf(st.projectId), idx = list.indexOf(st);
        const news = titles.map(t => newStep({ ...base, projectId: st.projectId, title: t }));
        list.splice(idx, 1, ...news);
        state.steps = state.steps.filter(s => s.id !== st.id).concat(news);
        list.forEach((s, i) => s.order = i);
      } else {
        // Splitting a single task turns it into a small project.
        state.steps = state.steps.filter(s => s.id !== st.id);
        const p = createProject(st.title, titles.map(t => ({ t, m: each, e: st.energy, c: st.context })), { deadline: st.deadline || null });
        save(); closeSheet(); go('project/' + p.id); toast('Split into smaller steps. Much easier to start.', true); return;
      }
      if (state.focus && state.focus.id === st.id) state.focus = null;
      save(); closeSheet(); render(); toast('Split into smaller steps. Much easier to start.', true);
    },
    busy: fd => {
      const id = fd.get('id'), weekly = fd.get('type') === 'weekly';
      const title = cap(fd.get('title')) || 'Busy';
      const start = fd.get('start'), end = fd.get('end');
      if (!start || !end) return;
      let b;
      if (weekly) {
        const days = fd.getAll('days').map(Number);
        if (!days.length) { alert('Pick at least one day.'); return; }
        b = { title, weekly: true, days, start, end, protect: !!fd.get('protect'), soft: !!fd.get('soft') };
      } else {
        const date = parseDay(fd.get('date') || dayKey(Date.now()));
        let s = atTime(date, start), e = atTime(date, end); if (e <= s) e += DAY;
        b = { title, s, e, protect: !!fd.get('protect'), soft: !!fd.get('soft') };
      }
      snapshot();
      if (id) { const i = state.busy.findIndex(x => x.id === id); state.busy[i] = { ...b, id, source: state.busy[i].source, kind: state.busy[i].kind }; }
      else state.busy.push({ ...b, id: uid() });
      save(); closeSheet(); render(); toast('Saved. Your plan has been rebuilt around it.', true);
    },
    wrap: fd => {
      splitLines(fd.get('text')).forEach(t => state.inbox.push({ id: uid(), text: cap(t), at: Date.now() }));
      state.wrappedDay = dayKey(Date.now()); save(); closeSheet(); render(); toast('Day closed. Rest well. 🌙');
    },
  };

  const changes = {
    deadline: el => { P(el.dataset.id).deadline = el.value || null; save(); render(); },
    'g-deadline': el => { state.draft.deadline = el.value || null; save(); },
    set: el => {
      const k = el.dataset.key, st = state.settings;
      st[k] = el.type === 'checkbox' ? el.checked : el.type === 'number' ? Math.max(+el.min || 0, Math.min(+el.max || 1e9, +el.value || 0)) : el.value;
      save(); render();
    },
    lowspoon: () => actions.lowspoon(),
    ics: el => readFile(el, text => {
      const r = importICS(text);
      snapshot();
      state.busy = state.busy.filter(b => b.source !== 'ics').concat(r.out);
      save(); render();
      toast(`Imported ${r.out.length} busy time${r.out.length === 1 ? '' : 's'} from your calendar${r.skippedAllDay ? ` (skipped ${r.skippedAllDay} all-day events)` : ''}.`, true);
    }),
    import: el => readFile(el, text => {
      try {
        const s = JSON.parse(text);
        if (!s || !Array.isArray(s.steps) || !Array.isArray(s.projects)) throw new Error('bad');
        if (!confirm('Replace everything on this device with this backup?')) return;
        const d = defaults(), key = state.ai?.key || ''; state = { ...d, ...s, settings: { ...d.settings, ...(s.settings || {}) } }; state.ai = { ...d.ai, ...(s.ai || {}), key };
        save(); go('today'); toast('Backup restored.');
      } catch { alert('That file doesn’t look like a NeuroPlan backup.'); }
    }),
  };
  function readFile(input, cb) { const f = input.files && input.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => { cb(String(r.result)); input.value = ''; }; r.readAsText(f); }

  // ---------- calendar file import (.ics), parsed locally ----------
  function parseICS(text) {
    const lines = String(text).replace(/\r?\n[ \t]/g, '').split(/\r?\n/);
    const evs = []; let cur = null;
    for (const line of lines) {
      if (line === 'BEGIN:VEVENT') cur = {};
      else if (line === 'END:VEVENT') { if (cur) evs.push(cur); cur = null; }
      else if (cur) {
        const i = line.indexOf(':'); if (i < 0) continue;
        const name = line.slice(0, i).split(';')[0].toUpperCase();
        if (!(name in cur)) cur[name] = line.slice(i + 1);
      }
    }
    return evs;
  }
  function icsDate(v) {
    if (!v) return null; v = v.trim();
    let m = v.match(/^(\d{4})(\d{2})(\d{2})$/);
    if (m) return { allDay: true, ms: new Date(+m[1], m[2] - 1, +m[3]).getTime() };
    m = v.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?$/);
    if (!m) return null;
    const a = [+m[1], m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)];
    return { allDay: false, ms: m[7] ? Date.UTC(...a) : new Date(...a).getTime() };
  }
  function icsDuration(v) {
    const m = String(v || '').match(/P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?/);
    if (!m) return 3600e3;
    return ((+m[1] || 0) * 7 * 24 * 60 + (+m[2] || 0) * 24 * 60 + (+m[3] || 0) * 60 + (+m[4] || 0)) * MIN || 3600e3;
  }
  function importICS(text) {
    const DAYS = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };
    const now = Date.now(), horizon = now + 60 * DAY, out = [];
    let skippedAllDay = 0;
    for (const e of parseICS(text)) {
      const s = icsDate(e.DTSTART); if (!s) continue;
      if (s.allDay) { skippedAllDay++; continue; }
      if ((e.TRANSP || '').trim() === 'TRANSPARENT' || (e.STATUS || '').trim() === 'CANCELLED') continue;
      let end = icsDate(e.DTEND)?.ms;
      if (!end) end = s.ms + icsDuration(e.DURATION);
      const title = (e.SUMMARY || 'Busy').replace(/\\([,;\\])/g, '$1').replace(/\\n/gi, ' ').trim() || 'Busy';
      if (e.RRULE) {
        const r = Object.fromEntries(e.RRULE.split(';').map(x => x.split('=')));
        if ((r.FREQ !== 'WEEKLY' && r.FREQ !== 'DAILY') || (+r.INTERVAL || 1) !== 1) continue;
        const until = r.UNTIL ? icsDate(r.UNTIL)?.ms : null;
        if (until && until < now) continue;
        const days = r.FREQ === 'DAILY' ? [0, 1, 2, 3, 4, 5, 6]
          : r.BYDAY ? r.BYDAY.split(',').map(d => DAYS[d.slice(-2)]).filter(x => x !== undefined) : [new Date(s.ms).getDay()];
        out.push({ id: uid(), title, weekly: true, days, start: hhmm(s.ms), end: hhmm(end), from: startOfDay(s.ms).getTime(), until, source: 'ics' });
      } else {
        if (end < now || s.ms > horizon) continue;
        out.push({ id: uid(), title, s: s.ms, e: end, source: 'ics' });
      }
    }
    return { out, skippedAllDay };
  }

  // ---------- AI mode (optional, off by default) ----------
  // Turns a brain dump into DRAFT projects and tasks. Nothing is created until you approve it.
  // Calls the Claude API directly from this device with your own API key. Only the text you
  // choose to send leaves the phone; your other tasks and calendar are never sent.
  const AI_MODEL = 'claude-sonnet-5-5';
  const AI_PRICE = { inPerM: 2, outPerM: 10 }; // USD per million tokens, Sonnet 5.5 list price
  const aiOn = () => !!(state.ai && state.ai.enabled && state.ai.key);

  const CONTEXTS = ['', 'home', 'out', 'computer', 'phone', 'hours'];
  const nullable = t => ({ anyOf: [{ type: t }, { type: 'null' }] });
  const AI_SCHEMA = {
    type: 'object', additionalProperties: false, required: ['projects', 'tasks', 'notes'],
    properties: {
      projects: {
        type: 'array', items: {
          type: 'object', additionalProperties: false, required: ['title', 'deadline', 'source', 'steps'],
          properties: {
            title: { type: 'string' },
            deadline: nullable('string'),
            source: { type: 'string' },
            steps: {
              type: 'array', items: {
                type: 'object', additionalProperties: false,
                required: ['title', 'kind', 'minutes', 'wait_days', 'energy', 'context', 'starter', 'minimum'],
                properties: {
                  title: { type: 'string' },
                  kind: { type: 'string', enum: ['task', 'wait'] },
                  minutes: { type: 'integer' },
                  wait_days: { type: 'integer' },
                  energy: { type: 'string', enum: ['low', 'med', 'high'] },
                  context: { type: 'string', enum: CONTEXTS },
                  starter: { type: 'string' },
                  minimum: { type: 'string' },
                },
              },
            },
          },
        },
      },
      tasks: {
        type: 'array', items: {
          type: 'object', additionalProperties: false, required: ['title', 'minutes', 'energy', 'context', 'deadline', 'source'],
          properties: {
            title: { type: 'string' }, minutes: { type: 'integer' },
            energy: { type: 'string', enum: ['low', 'med', 'high'] },
            context: { type: 'string', enum: CONTEXTS },
            deadline: nullable('string'), source: { type: 'string' },
          },
        },
      },
      notes: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['text'], properties: { text: { type: 'string' } } } },
    },
  };

  function aiSystemPrompt() {
    return `You help a neurodivergent person (ADHD, autism, executive-function differences) turn a messy brain dump into a plan.
Today is ${dayKey(Date.now())} (${new Date().toLocaleDateString('en-GB', { weekday: 'long' })}).

Sort everything in the brain dump into exactly one of:
- projects: anything that needs 3 or more steps. Merge lines that clearly belong to the same goal into one project.
- tasks: a single action that takes under about an hour.
- notes: feelings, ideas, worries or things that are not actions. Keep their wording.

How to write steps (this matters most):
- The first step of every project must be tiny and physical, under 10 minutes (e.g. "Find the letter from the council").
- Each step starts with a verb and describes one concrete, visible action. No vague steps like "Research" or "Sort out".
- Usually 3 to 10 steps. Keep steps under 60 minutes; split anything bigger.
- minutes: a realistic estimate, rounded to 5. For wait steps use 0.
- Use kind "wait" with wait_days for periods of waiting on someone else (post, processing, replies). For task steps wait_days is 0.
- energy: "low" for easy or boring-but-simple, "med" for normal, "high" for steps needing real focus (forms, writing, decisions).
- context: "phone" for calls, "hours" for things only possible in office hours, "out" for errands, "computer", "home", or "" for anywhere.
- starter: the 2-minute first move for that step (e.g. "Open the website"). minimum: what still counts on a bad day, or "".
- Do not invent specific facts such as fees, forms, phone numbers or official rules. When rules depend on the country or organisation, add a step to check the official website.
- Steps are a draft the person will edit, so be helpful but not exhaustive.

Other fields:
- deadline: YYYY-MM-DD only if the person mentioned a date or a clear time ("by Friday", "before my trip on the 20th"); otherwise null.
- source: copy the part of the brain dump the item came from.
- Titles are short and in the person's own language and words. Be kind; never judge.`;
  }

  async function aiCall(text) {
    return cleanAI(await aiRequest({ model: AI_MODEL, effort: 'medium', maxTokens: 16000, schema: AI_SCHEMA, system: aiSystemPrompt(), user: `Here is my brain dump:\n\n${text}` }));
  }
  async function aiRequest({ model, effort, maxTokens, schema, system, user }) {
    const body = {
      model, max_tokens: maxTokens, system,
      messages: [{ role: 'user', content: user }],
      output_config: { effort, format: { type: 'json_schema', schema } },
    };
    const headers = {
      'content-type': 'application/json',
      'x-api-key': state.ai.key,
      'anthropic-version': '2026-10-21',
      'anthropic-dangerous-direct-browser-access': 'true', // needed to call the API straight from a browser
    };
    const send = async withFallback => {
      const b = withFallback ? { ...body, fallbacks: 'default' } : body;
      const h = withFallback ? { ...headers, 'anthropic-beta': 'server-side-fallback-2026-07-01' } : headers;
      return fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: h, body: JSON.stringify(b) });
    };
    let res;
    try {
      res = await send(true);
      // If the refusal-fallback beta isn't accepted, retry once as a plain request.
      if (res.status === 400) {
        const peek = await res.clone().json().catch(() => ({}));
        if (/fallback|beta/i.test(peek?.error?.message || '')) res = await send(false);
      }
    } catch {
      try { res = await send(false); } catch { throw new Error('Couldn’t reach the AI. Check your internet connection and try again.'); }
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = data?.error?.message || `Error ${res.status}`;
      if (res.status === 401) throw new Error('That API key didn’t work. Check it in Library → Settings → AI helper.');
      if (res.status === 429) throw new Error('The AI is busy or your usage limit was reached. Try again in a minute.');
      if (res.status === 529 || res.status >= 500) throw new Error('The AI service is having a moment. Try again shortly.');
      throw new Error(msg);
    }
    const u = data.usage || {};
    state.ai.inTok = (state.ai.inTok || 0) + (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0);
    state.ai.outTok = (state.ai.outTok || 0) + (u.output_tokens || 0);
    save();
    if (data.stop_reason === 'refusal') throw new Error('The AI declined this one. Try rewording it, or break it down yourself.');
    if (data.stop_reason === 'max_tokens') throw new Error('That was a lot at once. Try sending a smaller part of your brain dump.');
    const block = (data.content || []).find(c => c.type === 'text');
    let out;
    try { out = JSON.parse(block.text); } catch { throw new Error('The AI’s answer came back garbled. Please try again.'); }
    return out;
  }

  // Never trust model output blindly: clamp numbers, fix enums, drop empty items.
  function cleanAI(o) {
    const en = e => ['low', 'med', 'high'].includes(e) ? e : 'med';
    const cx = c => CONTEXTS.includes(c) ? c : '';
    const mins = m => Math.min(240, round5(+m || 15));
    const dl = d => (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && !isNaN(parseDay(d))) ? d : null;
    const str = (s, n = 200) => String(s || '').trim().slice(0, n);
    const projects = (Array.isArray(o.projects) ? o.projects : []).map(p => ({
      id: uid(), title: str(p.title, 120), deadline: dl(p.deadline), source: str(p.source, 500),
      steps: (Array.isArray(p.steps) ? p.steps : []).slice(0, 30).map(s => s.kind === 'wait'
        ? { kind: 'wait', t: str(s.title, 160), days: Math.min(365, Math.max(1, Math.round(+s.wait_days || 7))) }
        : { t: str(s.title, 160), m: mins(s.minutes), e: en(s.energy), c: cx(s.context), s: str(s.starter), v: str(s.minimum) }).filter(s => s.t),
    })).filter(p => p.title && p.steps.length);
    const tasks = (Array.isArray(o.tasks) ? o.tasks : []).map(t => ({
      id: uid(), title: str(t.title, 160), minutes: mins(t.minutes), energy: en(t.energy), context: cx(t.context), deadline: dl(t.deadline), source: str(t.source, 500),
    })).filter(t => t.title);
    const notes = (Array.isArray(o.notes) ? o.notes : []).map(n => ({ id: uid(), text: str(n.text, 500) })).filter(n => n.text);
    return { projects, tasks, notes };
  }

  let aiBusy = false;
  async function runAI(text, fromInbox) {
    if (aiBusy) return;
    text = String(text || '').trim();
    if (!text) { toast('Write something in the brain dump first.'); return; }
    if (!aiOn()) { go('more'); toast('Turn on the AI helper and add your API key first.'); return; }
    ui.dumpText = fromInbox ? (ui.dumpText || '') : text;
    aiBusy = true; render();
    try {
      const r = await aiCall(text);
      if (!r.projects.length && !r.tasks.length && !r.notes.length) throw new Error('The AI didn’t find anything to plan. Try adding a bit more detail.');
      if (fromInbox) state.inbox = []; else ui.dumpText = '';
      state.aiReview = { ...r, at: Date.now() };
      save(); aiBusy = false; go('review');
    } catch (e) {
      aiBusy = false; render();
      openSheet(`<h2>That didn’t work</h2><p>${esc(e.message || e)}</p><p class="tiny">Nothing was changed. Your brain dump is still here.</p><button class="btn primary full" data-a="sheet-close">Okay</button>`);
    }
  }

  function vReview() {
    const r = state.aiReview;
    if (!r || (!r.projects.length && !r.tasks.length && !r.notes.length)) {
      if (r) { state.aiReview = null; save(); }
      return `<header class="top"><h1>All sorted</h1></header><p class="muted">Nothing left to review. 🌿</p><button class="btn primary full" data-a="nav" data-v="today">Go to Today</button>`;
    }
    let h = `<a class="back" href="#inbox">‹ Inbox</a><header class="top"><h1>Here’s a first draft</h1></header>
      <p class="muted">The AI suggested this. You decide: keep it, change it, or put it back.</p>`;
    if (r.projects.length) h += `<h3 class="section">Projects</h3>` + r.projects.map(p => `<section class="card">
      <div class="row between"><strong>${esc(p.title)}</strong>${p.deadline ? `<span class="badge">by ${fmtDay(parseDay(p.deadline))}</span>` : ''}</div>
      ${p.source ? `<p class="tiny">From: “${esc(p.source)}”</p>` : ''}
      <ol class="preview">${p.steps.map(s => `<li>${s.kind === 'wait' ? `⏳ ${esc(s.t)} <span class="tiny">(${s.days} days)</span>` : `${esc(s.t)} <span class="tiny">${fmtDur(s.m)} · ${ENERGY_SHORT[s.e]}</span>`}</li>`).join('')}</ol>
      <div class="row wrap"><button class="btn small primary" data-a="ai-keep" data-id="${p.id}">Looks good, add it</button>
        <button class="btn small" data-a="ai-edit" data-id="${p.id}">Change the steps</button>
        <button class="btn small ghost" data-a="ai-back" data-id="${p.id}">Put back in inbox</button></div></section>`).join('');
    if (r.tasks.length) h += `<h3 class="section">Single tasks</h3>` + r.tasks.map(t => `<section class="card">
      <div class="row between"><strong>${esc(t.title)}</strong>${t.deadline ? `<span class="badge">by ${fmtDay(parseDay(t.deadline))}</span>` : ''}</div>
      <p class="tiny">${fmtDur(t.minutes)} · ${ENERGY_SHORT[t.energy]}${t.context ? ' · ' + esc(CONTEXT[t.context]) : ''}</p>
      <div class="row wrap"><button class="btn small primary" data-a="ai-keep" data-id="${t.id}">Add it</button>
        <button class="btn small" data-a="ai-edit" data-id="${t.id}">Break it down instead</button>
        <button class="btn small ghost" data-a="ai-back" data-id="${t.id}">Put back in inbox</button></div></section>`).join('');
    if (r.notes.length) h += `<h3 class="section">Notes &amp; thoughts</h3><p class="tiny">These didn’t look like things to do. That’s fine.</p>` + r.notes.map(n => `<section class="card soft">
      <p>${esc(n.text)}</p><div class="row wrap"><button class="btn small" data-a="ai-back" data-id="${n.id}">Keep in inbox</button>
      <button class="btn small ghost" data-a="ai-drop" data-id="${n.id}">Let it go</button></div></section>`).join('');
    const total = r.projects.length + r.tasks.length;
    if (total > 1) h += `<button class="btn primary big full" data-a="ai-keepall">Add all ${total} plans and tasks</button>`;
    return h;
  }

  function aiFind(id) {
    const r = state.aiReview; if (!r) return {};
    for (const k of ['projects', 'tasks', 'notes']) { const i = r[k].findIndex(x => x.id === id); if (i >= 0) return { k, i, item: r[k][i] }; }
    return {};
  }
  function aiRemove(id) { const f = aiFind(id); if (f.item) state.aiReview[f.k].splice(f.i, 1); }
  function aiAccept(id) {
    const f = aiFind(id); if (!f.item) return;
    if (f.k === 'projects') createProject(f.item.title, f.item.steps, { deadline: f.item.deadline, fromAI: true });
    else if (f.k === 'tasks') state.steps.push(newStep({ title: cap(f.item.title), minutes: f.item.minutes, energy: f.item.energy, context: f.item.context, deadline: f.item.deadline }));
    aiRemove(id);
  }
  const aiCost = () => ((state.ai?.inTok || 0) * AI_PRICE.inPerM + (state.ai?.outTok || 0) * AI_PRICE.outPerM) / 1e6;

  Object.assign(actions, {
    'ai-dump': () => runAI($('#dump')?.value, false),
    'ai-inbox': () => runAI(state.inbox.map(i => i.text).join('\n'), true),
    'ai-keep': d => { snapshot(); aiAccept(d.id); save(); render(); toast('Added. You can still change anything.', true); },
    'ai-keepall': () => {
      snapshot();
      [...state.aiReview.projects, ...state.aiReview.tasks].map(x => x.id).forEach(aiAccept);
      save(); render(); toast('All added. Have a look in Today.', true);
    },
    'ai-edit': d => {
      const f = aiFind(d.id); if (!f.item) return;
      const steps = f.k === 'projects' ? f.item.steps : [];
      state.draft = { title: cap(f.item.title), steps: steps.map(s => ({ ...s })), deadline: f.item.deadline || null };
      aiRemove(d.id); ui.ask = null; save(); go('new');
    },
    'ai-back': d => {
      const f = aiFind(d.id); if (!f.item) return;
      state.inbox.push({ id: uid(), text: f.k === 'notes' ? f.item.text : (f.item.source || f.item.title), at: Date.now() });
      aiRemove(d.id); save(); render(); toast('Back in your inbox.');
    },
    'ai-drop': d => { snapshot(); aiRemove(d.id); save(); render(); toast('Let go. 🍃', true); },
    'ai-forget': () => {
      if (!confirm('Remove your API key from this phone and turn the AI helper off?')) return;
      state.ai = { ...state.ai, enabled: false, key: '' }; save(); render(); toast('API key removed.');
    },
  });
  Object.assign(changes, {
    busytype: el => el.form.classList.toggle('weekly', el.value === 'weekly'),
    'ai-enable': el => { state.ai = { ...(state.ai || {}), enabled: el.checked }; save(); render(); },
    'ai-key': el => { state.ai = { ...(state.ai || {}), key: el.value.trim() }; save(); render(); toast(el.value.trim() ? 'Key saved on this phone.' : 'Key removed.'); },
  });

  // ---------- v0.5: getting unstuck ----------
  // 1st "Not now": pick another time. 2nd: what's in the way? 3rd+: change the task, not the time.
  const REASONS = [['tired', 'I’m too tired'], ['notime', 'Not enough time'], ['howto', 'I don’t know how to start'], ['dread', 'I’m dreading it'], ['first', 'I need something else first'], ['came', 'Something came up']];
  function openNotNow(id) {
    const st = S(id); if (!st) return;
    const n = st.skips || 0;
    const move = `<div class="row"><button class="btn" data-a="cant-later" data-id="${st.id}">Later today</button><button class="btn" data-a="cant-tomorrow" data-id="${st.id}">Tomorrow</button></div>`;
    const reasons = REASONS.map(([k, l]) => `<button class="btn full left" data-a="nn" data-r="${k}" data-id="${st.id}">${l}</button>`).join('');
    if (n === 0) return openSheet(`<h2>No problem. When instead?</h2>${move}
      <details class="gap-top"><summary>Something is in the way</summary><div class="stack">${reasons}</div></details>`);
    if (n === 1) return openSheet(`<h2>What’s in the way?</h2><p class="tiny">It moved once already. Knowing why helps me help you.</p><div class="stack">${reasons}</div>
      <p class="tiny gap-top">Or just move it:</p>${move}`);
    openSheet(`<h2>This one keeps getting moved</h2>
      <p class="muted">Moved ${n} times. Moving it again probably won’t help, so let’s change something about it.</p>
      <div class="stack">
        <button class="btn full left primary" data-a="kit" data-id="${st.id}" data-r="stuck">Help me start</button>
        <button class="btn full left" data-a="cant-small" data-id="${st.id}">Make it smaller</button>
        <button class="btn full left" data-a="nn" data-r="first" data-id="${st.id}">I need something else first</button>
        <button class="btn full left" data-a="nn" data-r="waiting" data-id="${st.id}">I’m waiting on someone</button>
        <button class="btn full left" data-a="letgo" data-id="${st.id}">I don’t really need to do this</button>
        ${st.projectId ? `<button class="btn full left ghost" data-a="park" data-id="${st.projectId}">Park the whole project for now</button>` : ''}
      </div>
      <button class="btn ghost full" data-a="cant-tomorrow" data-id="${st.id}">Just move it to tomorrow</button>`);
  }
  function noteReason(st, r) { st.blocks = [...(st.blocks || []), { r, at: Date.now() }].slice(-10); }

  function fallbackKit(st, reason) {
    const t = st.title.toLowerCase();
    const kit = { first: '', ready: [], script: '', questions: [], stop: '', note: '', by: 'phone' };
    if (st.context === 'phone' || /^(call|phone|ring)\b/.test(t)) {
      Object.assign(kit, {
        first: 'Find the phone number and write it down', ready: ['Your reference or account number', 'Pen and paper', 'About 15 quiet minutes'],
        script: `Hi, my name is ___. I’m calling about ${st.title.replace(/^(call|phone|ring)\s+(the\s+)?/i, '')}. I’d like to ___. Can you tell me what I need to do next?`,
        questions: ['What happens next?', 'How long will it take?', 'Can you send that to me by email?'], stop: 'Stop once you have a next step or a date. Write it down.',
      });
    } else if (st.context === 'computer' || /(form|apply|online|website|email|book)/.test(t)) {
      Object.assign(kit, { first: 'Open the website or email and leave it open', ready: ['Reference numbers you might need', 'Your ID or documents, if asked for'], stop: 'Stop after the first page or the first answer. That counts.' });
    } else {
      Object.assign(kit, { first: `Put what you need for “${st.title}” in front of you`, ready: ['Everything for this task in one place'], stop: 'Stop after 2 minutes if you want. Starting is the win.' });
    }
    if (reason === 'dread' || reason === 'stuck') kit.note = 'Dreading something is normal. You only have to do the first step, and you can stop after it.';
    return kit;
  }
  const KIT_SCHEMA = { type: 'object', additionalProperties: false, required: ['first_step', 'have_ready', 'script', 'questions', 'stop_when', 'kind_note'], properties: {
    first_step: { type: 'string' }, have_ready: { type: 'array', items: { type: 'string' } }, script: { type: 'string' },
    questions: { type: 'array', items: { type: 'string' } }, stop_when: { type: 'string' }, kind_note: { type: 'string' } } };
  async function aiKit(st, reason) {
    const p = P(st.projectId);
    const done = p ? stepsOf(p.id).filter(x => x.done).map(x => x.title) : [];
    const why = { howto: 'they don’t know how to start', dread: 'they are dreading it', stuck: 'it has been postponed several times' }[reason] || 'they are stuck';
    const o = await aiRequest({
      model: AI_MODEL, effort: 'low', maxTokens: 3000, schema: KIT_SCHEMA,
      system: `You help an adult with ADHD start a task they are stuck on, because ${why}. Make a small starter kit.
- first_step: one tiny, physical, verb-first action that takes under 5 minutes.
- have_ready: up to 5 things to have in front of them. Empty if nothing.
- script: if the task means talking to someone (a call, a visit, a message), a short script in plain words with blanks like ___ for details you don't know. Otherwise "".
- questions: up to 3 questions to ask the other person, or [].
- stop_when: a clear, small point where it is fine to stop.
- kind_note: one short, warm sentence. No judgement, no pressure.
Never invent facts such as phone numbers, fees, opening hours or official rules. Say "check the official website" instead. Use the person's language.`,
      user: `Task: ${st.title}${p ? `\nProject: ${p.title}` : ''}${done.length ? `\nAlready done: ${done.join('; ')}` : ''}`,
    });
    const str = (x, n = 300) => String(x || '').trim().slice(0, n);
    const list = a => (Array.isArray(a) ? a : []).map(x => str(x, 160)).filter(Boolean).slice(0, 5);
    if (!str(o.first_step)) throw new Error('empty');
    return { first: str(o.first_step, 160), ready: list(o.have_ready), script: str(o.script, 800), questions: list(o.questions).slice(0, 3), stop: str(o.stop_when), note: str(o.kind_note), by: 'ai' };
  }
  async function openKit(id, reason) {
    const st = S(id); if (!st) return;
    noteReason(st, reason); save();
    if (!aiOn()) { st.kit = fallbackKit(st, reason); save(); return showKit(id); }
    openSheet(`<h2>Making a starter kit…</h2><p class="muted">For “${esc(st.title)}”. This takes a few seconds.</p>`);
    try { st.kit = await aiKit(st, reason); }
    catch (e) { st.kit = { ...fallbackKit(st, reason), failed: true }; }
    save(); showKit(id);
  }
  function showKit(id) {
    const st = S(id), k = st && st.kit; if (!k) return;
    openSheet(`<p class="eyebrow">Starter kit</p><h2>${esc(st.title)}</h2>
      ${k.note ? `<p class="muted">${esc(k.note)}</p>` : ''}
      <div class="kit-first"><span class="tiny">First step · a few minutes</span><strong>${esc(k.first)}</strong></div>
      ${k.ready.length ? `<h3 class="kit-h">Have ready</h3><ul class="kit-list">${k.ready.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
      ${k.script ? `<h3 class="kit-h">What to say</h3><blockquote class="script">${esc(k.script)}</blockquote>` : ''}
      ${k.questions.length ? `<h3 class="kit-h">Questions to ask</h3><ul class="kit-list">${k.questions.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
      ${k.stop ? `<p class="kit-stop"><strong>Fine to stop when:</strong> ${esc(k.stop)}</p>` : ''}
      <button class="btn primary big full" data-a="kit-start" data-id="${st.id}">Start the first step</button>
      <button class="btn ghost full" data-a="sheet-close">Keep it for later</button>
      <p class="tiny center">${k.by === 'ai' ? 'Made by the AI helper. Check details like numbers and rules yourself.' : k.failed ? 'The AI couldn’t be reached, so this was made on your phone.' : 'Made on your phone, no AI.'}</p>`);
  }

  // ---------- v0.5: AI capture with confidence and risk tiers ----------
  const HAIKU = 'claude-haiku-5-5';
  const CAP_SCHEMA = { type: 'object', additionalProperties: false, required: ['items'], properties: { items: { type: 'array', items: {
    type: 'object', additionalProperties: false,
    required: ['kind', 'title', 'project_id', 'minutes', 'energy', 'context', 'date', 'time', 'duration_minutes', 'deadline', 'check_question', 'if_not_task', 'wait_days', 'confidence', 'question', 'source'],
    properties: {
      kind: { type: 'string', enum: ['task', 'project_step', 'event', 'reminder', 'wait', 'note', 'unclear'] },
      title: { type: 'string' }, project_id: { type: 'string' }, minutes: { type: 'integer' },
      energy: { type: 'string', enum: ['low', 'med', 'high'] }, context: { type: 'string', enum: CONTEXTS },
      date: { type: 'string' }, time: { type: 'string' }, duration_minutes: { type: 'integer' }, deadline: { type: 'string' },
      check_question: { type: 'string' }, if_not_task: { type: 'string' }, wait_days: { type: 'integer' },
      confidence: { type: 'string', enum: ['high', 'medium', 'low'] }, question: { type: 'string' }, source: { type: 'string' },
    } } } } };
  function captureSystem() {
    const now = new Date();
    const projects = state.projects.filter(p => p.status === 'active').map(p => `- id ${p.id}: ${p.title}${p.deadline ? ` (deadline ${p.deadline})` : ''}`).join('\n') || '(none)';
    return `You sort quick notes from an adult with ADHD into a planner. Today is ${now.toLocaleDateString('en-GB', { weekday: 'long' })} ${dayKey(now)}.
Their active projects:
${projects}

Split the note into items. For each item choose kind:
- task: something to do with no fixed time ("buy stamps").
- project_step: a step that clearly belongs to one project above; set project_id to its id.
- event: a commitment at a fixed date and time ("dentist Tuesday at 10"). Set date YYYY-MM-DD, time HH:MM and duration_minutes (guess 60 if unknown).
- reminder: a check that depends on something ("if the bank hasn't replied by Friday, call them"). check_question is a yes/no question asked on that date ("Has the bank replied?"), if_not_task is what to do if the answer is no, date is when to ask.
- wait: waiting on someone or something, with wait_days.
- note: information with no action, or the person thinking aloud.
- unclear: you can't tell what they mean.
Titles: short, verb-first for tasks, in the person's own words and language.
confidence: high when the meaning is clear; medium when you had to assume something (say what in question); low when you would be guessing. For low, write one short question in question that would settle it.
Only use dates the person said or clearly implied. Never invent facts. Use "" or 0 for fields that don't apply. minutes: realistic estimate for tasks (5 to 240). source: the words the item came from.`;
  }
  const safeDate = d => (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && !isNaN(parseDay(d))) ? d : '';
  const safeTime = t => (typeof t === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(t)) ? t : '';
  async function aiCapture(text) {
    const o = await aiRequest({ model: HAIKU, effort: 'low', maxTokens: 4000, schema: CAP_SCHEMA, system: captureSystem(), user: text });
    const str = (x, n = 200) => String(x || '').trim().slice(0, n);
    const KINDS = ['task', 'project_step', 'event', 'reminder', 'wait', 'note', 'unclear'];
    return (Array.isArray(o.items) ? o.items : []).slice(0, 20).map(i => ({
      kind: KINDS.includes(i.kind) ? i.kind : 'unclear', title: str(i.title, 160), projectId: P(i.project_id) ? i.project_id : '',
      minutes: Math.min(240, round5(+i.minutes || 15)), energy: ['low', 'med', 'high'].includes(i.energy) ? i.energy : 'med', context: CONTEXTS.includes(i.context) ? i.context : '',
      date: safeDate(i.date), time: safeTime(i.time), dur: Math.min(600, Math.max(5, +i.duration_minutes || 60)), deadline: safeDate(i.deadline),
      ask: str(i.check_question), ifNot: str(i.if_not_task, 160), waitDays: Math.min(365, Math.max(1, +i.wait_days || 7)),
      conf: ['high', 'medium', 'low'].includes(i.confidence) ? i.confidence : 'low', question: str(i.question), source: str(i.source, 500),
    })).filter(i => i.title || i.source);
  }
  // Low-risk items go in straight away (with undo). Fixed events and deadline changes wait for a yes.
  function applyCapture(items, raw) {
    snapshot();
    const made = [], lines = [];
    const log = (type, id, line) => { made.push({ type, id }); lines.push(line); };
    for (const i of items) {
      const assumed = i.conf === 'medium' ? (i.question || 'The AI guessed some details') : null;
      if (i.conf === 'low' || i.kind === 'unclear') {
        const it = { id: uid(), text: i.source || i.title, at: Date.now(), q: i.question || 'What did you mean by this?' };
        state.inbox.push(it); log('inbox', it.id, `Asked: ${it.q}`); continue;
      }
      if (i.kind === 'event') {
        if (!i.date || !i.time) { const it = { id: uid(), text: i.source || i.title, at: Date.now(), q: 'When is this exactly?' }; state.inbox.push(it); log('inbox', it.id, `Asked when “${i.title}” is`); continue; }
        state.confirm.push({ id: uid(), type: 'event', title: i.title, date: i.date, time: i.time, dur: i.dur, source: i.source });
        lines.push(`To confirm: ${i.title}`); continue;
      }
      if (i.kind === 'note') { const n = { id: uid(), text: i.title || i.source, at: Date.now() }; state.notes.push(n); log('note', n.id, `Note: ${n.text}`); continue; }
      if (i.kind === 'reminder' || (i.kind === 'wait' && !i.projectId)) {
        const on = i.date || dayKey(addDays(Date.now(), i.kind === 'wait' ? i.waitDays : 7));
        const r = { id: uid(), ask: i.ask || `Has this happened: ${i.title}?`, ifNot: i.ifNot || `Follow up: ${i.title}`, on, created: Date.now(), assumed };
        state.reminders.push(r); log('reminder', r.id, `I’ll ask on ${fmtDay(parseDay(on))}: ${r.ask}`); continue;
      }
      const p = i.projectId && P(i.projectId);
      if (p) {
        const st = newStep({ projectId: p.id, order: stepsOf(p.id).length, title: cap(i.title), minutes: i.minutes, energy: i.energy, context: i.context || undefined, kind: i.kind === 'wait' ? 'wait' : 'task', waitDays: i.waitDays, assumed });
        state.steps.push(st); log('step', st.id, `${p.title}: ${st.title}`);
        if (i.deadline && i.deadline !== p.deadline) state.confirm.push({ id: uid(), type: 'deadline', projectId: p.id, deadline: i.deadline, title: p.title });
        continue;
      }
      const st = newStep({ title: cap(i.title), minutes: i.minutes, energy: i.energy, context: i.context || undefined, deadline: i.deadline || null, assumed });
      state.steps.push(st); log('step', st.id, `Task: ${st.title}`);
    }
    if (made.length) state.aiLog.unshift({ id: uid(), at: Date.now(), text: raw.slice(0, 200), lines, made });
    state.aiLog = state.aiLog.slice(0, 30);
    return lines;
  }
  async function captureText(text) {
    if (!aiOn()) {
      const items = splitLines(text);
      items.forEach(t => state.inbox.push({ id: uid(), text: cap(t), at: Date.now() }));
      save(); render(); toast(`Saved to your inbox (${items.length}).`); return;
    }
    toast('Sorting it…');
    try {
      const items = await aiCapture(text);
      if (!items.length) throw new Error('nothing');
      const lines = applyCapture(items, text);
      save(); render();
      if (state.confirm.length) openConfirm();
      toast(lines.length === 1 ? lines[0] : `Sorted into ${lines.length} things. See Library for details.`, true);
    } catch (e) {
      state.inbox.push({ id: uid(), text: cap(text), at: Date.now() });
      save(); render(); toast('Couldn’t reach the AI, so it’s safe in your inbox.');
    }
  }
  function openConfirm() {
    if (!state.confirm.length) return closeSheet();
    openSheet(`<h2>Add these?</h2><p class="tiny">These change your fixed plan, so I ask first.</p>
      <ul class="confirm">${state.confirm.map(c => `<li class="card"><p>${c.type === 'event'
        ? `<strong>${esc(c.title)}</strong><br><span class="muted">${fmtDay(parseDay(c.date))}, ${fmtTime(atTime(parseDay(c.date), c.time))} · ${fmtDur(c.dur)}</span>`
        : `New deadline for <strong>${esc(c.title)}</strong>: ${fmtDay(parseDay(c.deadline))}`}</p>
        <div class="row"><button class="btn small primary" data-a="conf-yes" data-id="${c.id}">Add</button><button class="btn small" data-a="conf-no" data-id="${c.id}">Not right</button></div></li>`).join('')}</ul>`);
  }
  function assumedItems() {
    return [...state.steps.filter(s => s.assumed && !s.done).map(s => ({ kind: 'step', id: s.id, title: s.title, why: s.assumed })),
      ...state.reminders.filter(r => r.assumed && !r.done).map(r => ({ kind: 'reminder', id: r.id, title: r.ask, why: r.assumed }))];
  }
  function undoLog(entry) {
    for (const m of entry.made) {
      if (m.type === 'step') state.steps = state.steps.filter(s => s.id !== m.id);
      if (m.type === 'reminder') state.reminders = state.reminders.filter(r => r.id !== m.id);
      if (m.type === 'note') state.notes = state.notes.filter(n => n.id !== m.id);
      if (m.type === 'inbox') state.inbox = state.inbox.filter(n => n.id !== m.id);
    }
    state.projects.forEach(p => stepsOf(p.id).forEach((s, i) => s.order = i));
    entry.undone = true;
  }

  // ---------- v0.5: Library (everything that isn't Today) ----------
  function vLibrary() {
    const now = Date.now(), todayK = dayKey(now);
    const active = state.projects.filter(p => p.status === 'active');
    const parked = state.projects.filter(p => p.status === 'parked'), done = state.projects.filter(p => p.status === 'done');
    const singles = state.steps.filter(s => !s.projectId && !s.done).sort((a, b) => a.created - b.created);
    const guesses = assumedItems();
    const events = state.busy.filter(b => b.kind === 'event' && !b.weekly && b.e > now).sort((a, b) => a.s - b.s);
    const rems = state.reminders.filter(r => !r.done).sort((a, b) => a.on.localeCompare(b.on));
    let h = `<header class="top"><h1>Library</h1><button class="btn small ghost" data-a="nav" data-v="more">Settings</button></header>`;
    if (state.confirm.length) h += `<button class="card ask linkcard" data-a="confirm-open">${state.confirm.length} thing${state.confirm.length > 1 ? 's' : ''} to confirm</button>`;
    if (state.inbox.length) h += `<button class="card linkcard" data-a="nav" data-v="inbox"><strong>To sort: ${state.inbox.length}</strong>${state.inbox.some(i => i.q) ? `<br><span class="tiny">Includes questions from the AI</span>` : ''}</button>`;
    if (guesses.length) h += `<h3 class="section">Please check</h3><p class="tiny">The AI had to guess here.</p><ul class="plain">${guesses.map(g => `<li><strong>${esc(g.title)}</strong><br><span class="tiny">${esc(g.why)}</span>
        <div class="row"><button class="btn small" data-a="g-ok" data-k="${g.kind}" data-id="${g.id}">Looks right</button>${g.kind === 'step' ? `<button class="btn small" data-a="edit" data-id="${g.id}">Change</button>` : ''}<button class="btn small ghost" data-a="g-rm" data-k="${g.kind}" data-id="${g.id}">Remove</button></div></li>`).join('')}</ul>`;
    h += `<button class="btn full" data-a="nav" data-v="week">See the whole week</button>`;
    h += `<header class="top section-top"><h3 class="section">Projects</h3><button class="btn small" data-a="newproj">+ New</button></header>`;
    h += active.length ? active.map(projectSummary).join('') : `<p class="muted">No active projects.</p>`;
    if (singles.length) h += `<h3 class="section">Tasks</h3><ul class="steps">${singles.map(stepRow).join('')}</ul>`;
    if (events.length || rems.length) h += `<h3 class="section">Coming up</h3><ul class="plain">
      ${events.map(b => `<li><strong>${esc(b.title)}</strong><br><span class="tiny">${fmtDay(b.s)}, ${fmtTime(b.s)}–${fmtTime(b.e)} · fixed</span></li>`).join('')}
      ${rems.map(r => `<li>${esc(r.ask)}<br><span class="tiny">I’ll ask ${r.on <= todayK ? 'today' : 'on ' + fmtDay(parseDay(r.on))}. If not: ${esc(r.ifNot)}</span></li>`).join('')}</ul>`;
    if (plan.waits.length) h += `<h3 class="section">Waiting for</h3><ul class="plain">${plan.waits.map(w => `<li>${esc(S(w.id).title)}<br><span class="tiny">${esc(P(w.projectId).title)} · ${w.started ? 'expected around ' + fmtDay(w.end) : 'starts after the step before'}</span></li>`).join('')}</ul>`;
    if (state.notes.length) h += `<details><summary>Notes (${state.notes.length})</summary><ul class="plain">${state.notes.slice().reverse().map(n => `<li>${esc(n.text)} <button class="btn small ghost" data-a="note-rm" data-id="${n.id}">Remove</button></li>`).join('')}</ul></details>`;
    const log = state.aiLog.filter(l => !l.undone).slice(0, 8);
    if (log.length) h += `<details><summary>What the AI did (${log.length})</summary><ul class="plain">${log.map(l => `<li><span class="tiny">${fmtDay(l.at)} ${fmtTime(l.at)} · “${esc(l.text.slice(0, 60))}${l.text.length > 60 ? '…' : ''}”</span><br>${l.lines.map(esc).join('<br>')}
        <br><button class="btn small ghost" data-a="log-undo" data-id="${l.id}">Undo this</button></li>`).join('')}</ul></details>`;
    if (parked.length) h += `<details><summary>Parked (${parked.length})</summary>${parked.map(projectSummary).join('')}</details>`;
    if (done.length) h += `<details><summary>Finished (${done.length})</summary>${done.map(projectSummary).join('')}</details>`;
    return h;
  }

  // ---------- sheets & toasts ----------
  let lastFocus = null;
  function openSheet(html) {
    lastFocus = document.activeElement;
    const sh = $('#sheet');
    sh.querySelector('.sheet-body').innerHTML = `<button class="sheet-x" data-a="sheet-close" aria-label="Close">✕</button>` + html;
    sh.hidden = false;
    setTimeout(() => (sh.querySelector('input:not([type=hidden]),textarea,select') || sh.querySelector('button'))?.focus(), 30);
  }
  function closeSheet() { const sh = $('#sheet'); if (sh.hidden) return; sh.hidden = true; sh.querySelector('.sheet-body').innerHTML = ''; try { lastFocus && lastFocus.focus(); } catch { } }

  function openCapture() {
    openSheet(`<h2>What’s on your mind?</h2>
      <form data-form="capture" class="stack" id="capForm"><textarea name="text" rows="4" required placeholder="Type, or tap the microphone on your keyboard"></textarea>
      <button class="btn primary big" data-mode="save">Save</button>
      <button class="btn ghost" data-mode="plan">Break it into steps myself</button></form>
      <p class="tiny">${aiOn() ? 'The AI sorts it. Simple things go straight in; anything that changes your fixed plan, it asks first. You can undo everything.' : 'It goes to your inbox. Turn on the AI helper in Settings to have it sorted for you.'}</p>`);
  }

  function openEdit(id) {
    const st = S(id); if (!st) return;
    if (st.kind === 'wait') {
      return openSheet(`<h2>Waiting period</h2><form data-form="step" class="stack"><input type="hidden" name="id" value="${st.id}">
        <label class="field">Waiting for<input name="title" value="${esc(st.title)}" required></label>
        <label class="field">About how many days?<input name="waitDays" type="number" min="1" max="365" value="${esc(st.waitDays || 7)}"></label>
        <button class="btn primary">Save</button></form>
        <button class="btn ghost danger full" data-a="delstep" data-id="${st.id}">Delete</button>`);
    }
    openSheet(`<h2>Edit step</h2><form data-form="step" class="stack"><input type="hidden" name="id" value="${st.id}">
      <label class="field">What is it?<input name="title" value="${esc(st.title)}" required></label>
      <label class="field">About how long?<select name="minutes">${MINUTES.map(m => `<option value="${m}" ${m === st.minutes ? 'selected' : ''}>${fmtDur(m)}</option>`).join('')}${MINUTES.includes(st.minutes) ? '' : `<option selected value="${st.minutes}">${fmtDur(st.minutes)}</option>`}</select></label>
      <fieldset class="chips"><legend class="tiny">Brain power needed</legend>${Object.entries(ENERGY).map(([k, l]) => `<label class="chip"><input type="radio" name="energy" value="${k}" ${st.energy === k ? 'checked' : ''}>${l}</label>`).join('')}</fieldset>
      <label class="field">Where / how?<select name="context">${Object.entries(CONTEXT).map(([k, l]) => `<option value="${k}" ${st.context === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label class="field">2-minute starter <span class="tiny">(the tiniest first move)</span><input name="starter" value="${esc(st.starter)}" placeholder="e.g. open the website"></label>
      <label class="field">Minimum version <span class="tiny">(what counts on a bad day)</span><input name="mvv" value="${esc(st.mvv)}" placeholder="e.g. just do page one"></label>
      ${st.projectId ? '' : `<label class="field">Deadline <span class="tiny">(optional)</span><input type="date" name="deadline" value="${esc(st.deadline || '')}"></label>`}
      <button class="btn primary">Save</button></form>
      ${calBlock(st)}
      <div class="row wrap gap-top"><button class="btn small" data-a="split" data-id="${st.id}">🔍 Make it smaller</button>
      ${!st.done && isAvailable(st) ? `<button class="btn small" data-a="focus" data-id="${st.id}">▶ Start now</button>` : ''}
      <button class="btn small ghost danger" data-a="delstep" data-id="${st.id}">Delete</button></div>`);
  }

  function calBlock(st) {
    const it = plan.byId[st.id]; if (!it || st.done) return '';
    return `<div class="card soft gap-top"><p class="tiny">${it.pinned ? '📌 Fixed' : 'Planned'}: ${fmtDay(it.s)}, ${fmtTime(it.s)}–${fmtTime(it.e)}</p>
      <div class="row wrap">${it.pinned ? `<button class="btn small" data-a="cal-one" data-id="${st.id}">📅 Add to calendar again</button><button class="btn small ghost" data-a="unpin" data-id="${st.id}">Let NeuroPlan move it</button>`
        : `<button class="btn small" data-a="cal-one" data-id="${st.id}">📅 Add to my calendar</button>`}</div></div>`;
  }

  function openSplit(id) {
    const st = S(id); if (!st) return;
    const ideas = [st.starter, 'Get what you need ready', 'Do the first 10 minutes', 'Finish and tidy up'].filter(Boolean);
    openSheet(`<h2>Make it smaller</h2><p class="muted">Split “${esc(st.title)}” into smaller steps. Two or three is plenty.</p>
      <form data-form="split" class="stack"><input type="hidden" name="id" value="${st.id}">
      ${[0, 1, 2].map(i => `<label class="sr" for="sp${i}">Step ${i + 1}</label><input id="sp${i}" name="t" placeholder="Step ${i + 1}${i ? ' (optional)' : ''}" ${i === 0 ? 'required' : ''} value="${i === 0 && st.starter ? esc(st.starter) : ''}">`).join('')}
      <p class="tiny">Ideas: ${ideas.map(esc).join(' · ')}</p>
      <button class="btn primary">Split it</button></form>`);
  }

  function openBusy(id) {
    const b = id ? state.busy.find(x => x.id === id) : null;
    const weekly = b ? !!b.weekly : false;
    const date = b && !b.weekly ? dayKey(b.s) : dayKey(Date.now());
    const start = b ? (b.weekly ? b.start : hhmm(b.s)) : '10:00', end = b ? (b.weekly ? b.end : hhmm(b.e)) : '11:00';
    const days = b && b.weekly ? b.days : [1, 2, 3, 4, 5];
    openSheet(`<h2>${b ? 'Edit' : 'Add'} busy time</h2>
      <form data-form="busy" class="stack"><input type="hidden" name="id" value="${b ? b.id : ''}">
      <label class="field">What is it?<input name="title" value="${esc(b ? b.title : '')}" placeholder="e.g. Work, school run, therapy"></label>
      <fieldset class="chips"><legend class="tiny">How often?</legend>
        <label class="chip"><input type="radio" name="type" value="once" ${weekly ? '' : 'checked'} data-change="busytype">Once</label>
        <label class="chip"><input type="radio" name="type" value="weekly" ${weekly ? 'checked' : ''} data-change="busytype">Every week</label></fieldset>
      <label class="field only-once">Date<input type="date" name="date" value="${date}"></label>
      <fieldset class="chips only-weekly"><legend class="tiny">Which days?</legend>${[1, 2, 3, 4, 5, 6, 0].map(d => `<label class="chip"><input type="checkbox" name="days" value="${d}" ${days.includes(d) ? 'checked' : ''}>${WD[d]}</label>`).join('')}</fieldset>
      <div class="row"><label class="field">From<input type="time" name="start" value="${start}" required></label><label class="field">Until<input type="time" name="end" value="${end}" required></label></div>
      <label class="toggle"><input type="checkbox" name="protect" ${b && b.protect ? 'checked' : ''}><span><strong>Protected time</strong><br><small>Rest, meals, prayer, recovery. Shown as protected.</small></span></label>
      <label class="toggle"><input type="checkbox" name="soft" ${b && b.soft ? 'checked' : ''}><span><strong>Flexible</strong><br><small>Can be used for a task only when a deadline would otherwise be missed (for example the gym).</small></span></label>
      <button class="btn primary">Save</button></form>
      ${b ? `<button class="btn ghost danger full" data-a="busy-del" data-id="${b.id}">Delete</button>` : ''}`);
    if (weekly) $('#sheet form').classList.add('weekly');
  }

  let toastTimer = null;
  function toast(msg, withUndo) {
    const t = $('#toast');
    t.innerHTML = `<span>${esc(msg)}</span>${withUndo && undoSnap ? '<button class="btn small" data-a="undo">Undo</button>' : ''}`;
    t.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(hideToast, 5000);
  }
  function hideToast() { $('#toast').hidden = true; }

  // ---------- wiring ----------
  document.addEventListener('click', e => {
    const el = e.target.closest('[data-a]');
    if (el && actions[el.dataset.a]) { actions[el.dataset.a](el.dataset, el, e); return; }
    if (e.target.id === 'sheet') closeSheet();
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') closeSheet();
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[role=button][data-a]')) { e.preventDefault(); e.target.click(); }
  });
  document.addEventListener('submit', e => {
    const f = e.target.closest('form[data-form]'); if (!f) return;
    e.preventDefault();
    if (e.submitter && e.submitter.dataset.mode) f.dataset.mode = e.submitter.dataset.mode;
    forms[f.dataset.form] && forms[f.dataset.form](new FormData(f), f);
  });
  document.addEventListener('change', e => {
    const el = e.target.closest('[data-change]');
    if (el && changes[el.dataset.change]) changes[el.dataset.change](el, e);
  });
  window.addEventListener('hashchange', () => { closeSheet(); render(); window.scrollTo(0, 0); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { if (state.focus) requestWake(); safeRender(); } });

  // Refresh the plan every minute, but never while you're typing or a sheet is open.
  function safeRender() {
    const a = document.activeElement;
    if (!$('#sheet').hidden || (a && a.matches('input,textarea,select'))) return;
    render();
  }
  setInterval(safeRender, 60e3);

  try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch { }
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    navigator.serviceWorker.register('sw.js').catch(() => { });
  }

  // Exposed for automated tests only.
  window.__np = { get state() { return state; }, buildPlan, importICS };
  render();
})();
