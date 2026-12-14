// "Not now", rest days and low days.
import { record } from '../../learning/history.js';
import { quickDefaults, quickPlace, setQuick, setQuickEnergy, setQuickPlaceAt } from '../../action/time-suggestions.js';
import { makeSmaller } from '../../app/smaller.js';
import { addDays, niceTime, nowMin, pad, toMin, today } from '../../core/dates.js';
import { BLOCKS } from '../../domain/kinds.js';
import { curStep, todoDone } from '../../domain/rules.js';
import { piecesOn } from '../../planning/roadmap.js';
import { countToday, nowPick } from '../../planning/today.js';
import { NATIVE } from '../../platform/env.js';
import { find } from '../../storage/items.js';
import { save, snapshot, state } from '../../storage/store.js';
import { render } from '../router.js';
import { closeSheet, sheet } from '../sheet.js';
import { startFocus } from '../sheets/focus.js';
import { quickShow } from '../sheets/quick.js';
import { toast, undoable } from '../toast.js';
import { TALKY } from '../../understanding/ai-smaller.js';

export const postponeActions = {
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
    whynot: el => {
      const id = el.dataset.id;
      sheet(`<h2>What’s in the way?</h2><p class="m small">Any answer is fine. So is skipping this.</p>
        <div class="chips">${BLOCKS.map(([r, l]) => `<button class="chip" data-a="why" data-r="${r}" data-id="${id}">${l}</button>`).join('')}</div>
        <button class="link quiet" data-a="notnow" data-id="${id}">Skip, move it to tomorrow</button>`);
    },
    why: el => {
      const t = find(el.dataset.id), s = t && curStep(t), id = el.dataset.id, r = el.dataset.r; if (!s) return;
      const tmr = `<button class="link quiet" data-a="notnow" data-id="${id}">Tomorrow instead</button>`;
      s.block = { r, on: today() }; record('reason', t, s, { reason: r }); save(); render();
      if (r === 'how') return sheet(`<h2>Let’s find out first</h2><p class="m small">Not knowing how is a step of its own.</p>
        <button class="btn p" data-a="findout" data-id="${id}">Add a 5-minute “find out how” step</button>
        <button class="btn" data-a="smaller" data-id="${id}">Break it into smaller steps</button>${tmr}`);
      if (r === 'energy') return sheet(`<h2>Low energy is fine</h2>
        <button class="btn p" data-a="tiny" data-id="${id}">Something tiny instead</button>
        <button class="btn" data-a="laterh" data-h="3" data-id="${id}">This one in 3 hours</button>${tmr}`);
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
      setQuick(null);
      const sub = { clock: 'Beat the clock: how far can you get in 5 minutes?', music: 'Music on first. Then just begin.', look: 'Just look at it. Nothing else is needed.' }[k];
      startFocus({ type: 'todo', id: t.id, title: k === 'look' ? `Just look at it: ${s.t}` : s.t, sub, min: s.min, pickup: s.pickup, partial: k === 'look', look: k === 'look' }, k === 'clock' ? 5 : k === 'look' ? 2 : s.min);
    },
    prep: el => {
      const t = find(el.dataset.id), s = t && curStep(t); if (!s) return;
      const before = snapshot();
      t.steps.splice(t.steps.indexOf(s), 0, { t: TALKY.test(s.t) ? 'Write down what you’ll say, in 3 short lines' : `Get things ready for: ${s.t}`, min: 3, wait: 0, done: false, where: s.where || 'any' });
      t.skips = 0; save(); closeSheet(); render(); undoable('Added a 3-minute first step. That’s all for now.', before);
    },
    findout: el => {
      const t = find(el.dataset.id), s = t && curStep(t); if (!s) return;
      const before = snapshot();
      t.steps.splice(t.steps.indexOf(s), 0, { t: `Find out how to: ${s.t}`.slice(0, 160), min: 5, wait: 0, done: false, where: 'any' });
      t.skips = 0; save(); closeSheet(); render(); undoable('Added. Just find out, nothing else.', before);
    },
    // Too tired for this one: set it aside for a few hours and offer the smallest other thing.
    tiny: el => {
      const t = find(el.dataset.id); if (!t) return;
      t.later = Date.now() + 3 * 3600e3; record('notnow', t, curStep(t)); save(); render();
      quickDefaults(); setQuickEnergy('low'); setQuickPlaceAt(Date.now());
      setQuick({ min: 5, place: quickPlace, energy: 'low', until: Date.now() + 5 * 60e3, seen: ['todo' + t.id], swaps: 0 });
      quickShow();
    },
    laterh: el => {
      const t = find(el.dataset.id); if (!t) return;
      t.later = Date.now() + (+el.dataset.h) * 3600e3; record('notnow', t, curStep(t)); save(); closeSheet(); render();
      const d = new Date(t.later); toast(`Okay. It’s back around ${niceTime(`${pad(d.getHours())}:${pad(Math.floor(d.getMinutes() / 5) * 5)}`)}.`);
    },
    notnow: el => {
      const t = find(el.dataset.id), before = snapshot();
      t.skips = (t.skips || 0) + 1; t.snooze = addDays(today(), 1); // "Not now" always works
      record('notnow', t, curStep(t));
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
    lowday: () => { const ct = countToday(); ct.low = !ct.low; save(); closeSheet(); render(); toast(ct.low ? 'Low day. One small thing is enough.' : 'Back to a normal day.'); },
    // Today's "⋯": the extras, out of the way.
    todaymenu: () => {
      const k = today(), any = !!nowPick() || piecesOn(k).length, reminded = NATIVE ? state.nudges : state.calDay === k;
      sheet(`<div class="todaymenu"><h2>More</h2>
        <button class="btn g" data-a="quick">I have some time</button>
        ${NATIVE && reminded ? `<button class="btn g" data-a="plan">Today’s nudges</button>` : `<button class="btn g" data-a="plan">Remind me today</button>`}
        ${countToday().rest ? '' : `<button class="btn g" data-a="lowday">${countToday().low ? 'Back to a normal day' : 'Low day? Make today smaller'}</button>`}
        ${any && !countToday().rest ? `<button class="btn g" data-a="rest">Rough day? Fresh start</button>` : ''}
        <button class="link quiet" data-a="close">Close</button></div>`);
    },
};
