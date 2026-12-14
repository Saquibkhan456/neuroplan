// The Today screen.
import { contextLine } from '../context-line.js';
import { hintFor } from '../../strategy/help.js';
import { helpAttrs } from '../help-button.js';
import { easyStep } from '../../action/recovery.js';
import { WDL, addDays, daysBetween, niceDay, niceTime, today } from '../../core/dates.js';
import { cap1, esc, joinAnd } from '../../core/text.js';
import { choreDue, curStep, habitDue, habitMissedYesterday, isHard, pct, pieceMin, realSteps, todoDone } from '../../domain/rules.js';
import { estTxt, estimate } from '../../learning/estimates.js';
import { dayEndMin, dayNowMin } from '../../planning/day.js';
import { track, whyToday } from '../../planning/explain.js';
import { doneToday, piecesOn, roadmap } from '../../planning/roadmap.js';
import { countToday, nowPick } from '../../planning/today.js';
import { NATIVE } from '../../platform/env.js';
import { nudgeBlocked } from '../../app/nudge-health.js';
import { state } from '../../storage/store.js';

export const trackHtml = t => { const r = track(t); return r ? `<p class="m small track">${esc(r.txt)}${r.fix ? ` <button class="link inline" data-a="setdue" data-id="${t.id}" data-d="${r.fix}">${r.fixTxt || 'Use this date'}</button>` : ''}</p>` : ''; };

export function hintHtml(t, s) {
  const h = s.block && daysBetween(s.block.on, today()) <= 14 && hintFor(s.block.r, s, state.events);
  return h ? `<p class="m small hint">${h.text} <button class="link inline" ${helpAttrs(h, t.id)}>${h.label}</button></p>` : '';
}

// Sunday (or Monday, if Sunday was missed): "Look what you did". In the app only, never a ping. Hidden on an empty week: no guilt.
export const WEEK_SEEN = 'neuroplan.weekseen';

export function weekCard() {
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

export function vToday() {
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
      ${e ? `<p class="m small">An easy way back in:</p><h2>${esc(e.s.t)}</h2><p class="m small">${estTxt(e.s)}</p>
        <button class="btn p" data-a="backstart" data-id="${e.t.id}">Start with this</button>` : ''}
      <button class="${e ? 'link quiet' : 'btn p'}" data-a="backok">Show me today</button></div>`;
  }
  // A finite day: "Today: 3 pieces · about 35 min", one tick per piece. When they're done (or it's late), the day closes.
  const pcsAll = piecesOn(k), dtAll = doneToday(), totAll = dtAll + pcsAll.length;
  const minsAll = state.items.reduce((n, x) => n + (x.kind === 'todo' ? x.steps.filter(s => s.doneOn === k).reduce((a, s) => a + pieceMin(s), 0) : 0), 0) + pcsAll.reduce((a, p) => a + (p.s.wait ? pieceMin(p.s) : estimate(p.s).n), 0);
  const dayline = totAll && !ct.rest ? `<p class="dayline">${ct.low ? 'Low day · ' : ''}${pcsAll.length ? `Today: ${totAll} piece${totAll === 1 ? '' : 's'} · about ${minsAll} min` : 'Today’s pieces are done ✓'} <span class="ticks" aria-hidden="true">${'<i class="d"></i>'.repeat(dtAll)}${'<i></i>'.repeat(pcsAll.length)}</span></p>` : '';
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
    const then = isPiece ? pcs.filter(p => p.t !== t).slice(0, 1).map(p => `<p class="m small then">Then: ${esc(p.s.wait ? `Check: ${p.s.t}` : p.s.t)}${p.s.wait ? '' : ` · ${estTxt(p.s)}`}</p>`).join('') : '';
    if (s.wait) {
      top = `<div class="card"><span class="label">Check</span><h1>Has this finished?</h1><p>${esc(s.t)}</p><p class="m small">${esc(t.title)}</p>
        <button class="btn p" data-a="waitdone" data-id="${t.id}">Yes, it’s done</button>
        <button class="btn g" data-a="waitmore" data-id="${t.id}">Not yet</button></div>`;
    } else {
      top = `<div class="card"><span class="label">Now</span>
        <h1>${esc(s.t)}</h1>
        ${whyToday(t) ? `<p class="m small because">${esc(whyToday(t))}</p>` : ''}
        <p class="m"><button class="mins est" data-a="est" data-id="${t.id}">${estTxt(s)}<small>${estimate(s).how}</small></button></p>
        ${contextLine(estimate(s).n)}
        ${rs.length > 1 ? `<p class="m small gain">${esc(t.title)} · ${pct(t)}% → ${pct(t, s)}%</p>` : ''}${isPiece && /^(Tight|Its date)/.test(track(t)?.txt || '') ? trackHtml(t) : ''}
        ${s.pickup ? `<p class="m small pickup">Pick up: ${esc(s.pickup)}</p>` : ''}
        <button class="btn p" data-a="start" data-id="${t.id}">Just start (2 min)</button>${hintHtml(t, s)}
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
