// window.NP: what the Android layer may call.
import { setQuick } from '../action/time-suggestions.js';
import { shared } from './capture.js';
import { completePick, finishStep } from './complete.js';
import { listening, setDraft, startListening, stopListening } from './voice.js';
import { addDays, toHM, today } from '../core/dates.js';
import { curStep, pieceMin, realSteps, todoDone } from '../domain/rules.js';
import { focusTook } from '../learning/focus-record.js';
import { dayEndMin, dayNowMin, planDay } from '../planning/day.js';
import { doneToday, piecesOn } from '../planning/roadmap.js';
import { countToday, nowPick } from '../planning/today.js';
import { NATIVE } from '../platform/env.js';
import { eventText } from '../platform/files.js';
import { find } from '../storage/items.js';
import { save, state } from '../storage/store.js';
import { A } from '../ui/actions/index.js';
import { $ } from '../ui/dom.js';
import { go, render, view } from '../ui/router.js';
import { closeSheet } from '../ui/sheet.js';
import { itemSheet } from '../ui/sheets/edit.js';
import { closeFocus, focusPick, openFocus, startFocus } from '../ui/sheets/focus.js';
import { toast } from '../ui/toast.js';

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
    if (!$('#focus').hidden) { closeFocus(); setQuick(null); return true; }
    if (!$('#sheet').hidden) { closeSheet(); return true; }
    return false;
  },
};
