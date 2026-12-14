// Changing things that are saved.
import { record, unrecord } from '../../learning/history.js';
import { finishStep } from '../../app/complete.js';
import { addDays, today } from '../../core/dates.js';
import { clampInt } from '../../core/text.js';
import { convert, guessWhere, newItem, parkItem, unparkItem } from '../../domain/factory.js';
import { KINDS } from '../../domain/kinds.js';
import { curStep, todoDone } from '../../domain/rules.js';
import { countToday } from '../../planning/today.js';
import { addItems, find, forgetWords } from '../../storage/items.js';
import { save, snapshot, state } from '../../storage/store.js';
import { $ } from '../dom.js';
import { go, render, view } from '../router.js';
import { closeSheet } from '../sheet.js';
import { itemSheet, stepsSheet } from '../sheets/edit.js';
import { toast, undoable } from '../toast.js';
import { splitList } from '../../understanding/quick-parse.js';

export const itemsActions = {
    rekind: el => {
      const it = find(el.dataset.id), k = el.dataset.k; if (!it || !KINDS[k] || k === it.kind) return;
      const before = snapshot(), nu = k === 'park' ? parkItem(it, '') : { ...convert(it, k), id: it.id, created: it.created };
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
        s.t = v; if (!s.wait) { const m = clampInt(get('step-m', i)?.value, 1, 120, s.min); if (m !== s.min) { s.min = m; s.own = true; } } out.push(s);
      });
      const nv = (get('step-t', 'new')?.value || '').trim().slice(0, 160);
      if (nv) out.push({ t: nv, min: clampInt(get('step-m', 'new')?.value, 1, 120, 10), wait: 0, done: false, where: guessWhere(nv + ' ' + t.title) });
      if (!out.some(s => !s.done) && !todoDone(t)) { toast('Keep at least one step, or remove the plan.'); return; }
      t.steps = out; save(); closeSheet(); render(); undoable('Saved.', before);
    },
    later: el => { const t = find(el.dataset.id); t.snooze = addDays(today(), 7); t.skips = 0; record('notnow', t, curStep(t)); save(); closeSheet(); render(); toast('Moved to next week.'); },
    park: el => { const t = find(el.dataset.id); const before = snapshot(); state.items[state.items.indexOf(t)] = parkItem(t, 'Parked from your plans'); save(); closeSheet(); render(); undoable('Parked. It’s safe in Plans.', before); },
    unpark: el => {
      const t = find(el.dataset.id);
      state.items[state.items.indexOf(t)] = unparkItem(t);
      save(); closeSheet(); render(); toast('Added to your to-dos.');
    },
    waitdone: el => { const t = find(el.dataset.id), s = curStep(t); s.done = true; s.doneOn = today(); save(); render(); toast('Good. On to the next step.'); },
    waitmore: el => { const t = find(el.dataset.id); curStep(t).until = addDays(today(), 3); save(); render(); toast('I’ll ask again in 3 days.'); },
    more: () => { countToday().more = true; save(); render(); },
    habit: el => { const h = find(el.dataset.id), k = today(); h.log = h.log || {}; if (h.log[k]) delete h.log[k]; else h.log[k] = 1; (h.log[k] ? record : unrecord)('done', h); save(); closeSheet(); render(); if (h.log[k]) toast('Done. That counts.'); },
    chore: el => { const c = find(el.dataset.id), k = today(); if (c.last === k) c.last = c.prev || null; else { c.prev = c.last; c.last = k; } (c.last === k ? record : unrecord)('done', c); save(); closeSheet(); render(); if (c.last === k) toast('Done. That counts.'); },
    step: el => { const t = find(el.dataset.id), s = t.steps[+el.dataset.i]; const before = snapshot(); s.done = !s.done; if (s.done) s.doneOn = today(); else delete s.doneOn; if (!s.wait) { (s.done ? record : unrecord)('done', t, s); const ct = countToday(); ct.n = Math.max(0, ct.n + (s.done ? 1 : -1)); } save(); render(); undoable(s.done ? 'Ticked off.' : 'Un-ticked.', before); },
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
    forget: el => { closeSheet(); forgetWords([el.dataset.id]); render(); toast('Those words are deleted.'); },
    forgetall: () => { if (confirm('Delete all your saved words? Your plans, lists and routines stay.')) { forgetWords(state.notes.map(n => n.id)); render(); toast('Your saved words are deleted.'); } },
};
