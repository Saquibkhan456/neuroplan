// Capture: understand, check, save, confirm.
import { freshDraft, setDraft } from './voice.js';
import { niceDay, niceTime, today } from '../core/dates.js';
import { cap1, joinAnd } from '../core/text.js';
import { newItem } from '../domain/factory.js';
import { curStep, pieceMin } from '../domain/rules.js';
import { roadmap } from '../planning/roadmap.js';
import { whenBack } from '../planning/when-back.js';
import { NATIVE } from '../platform/env.js';
import { nudgeBlocked } from './nudge-health.js';
import { addItems, keepWords } from '../storage/items.js';
import { save, snapshot, state } from '../storage/store.js';
import { go } from '../ui/router.js';
import { toast, undoable } from '../ui/toast.js';
import { SONNET, aiOn, aiRequest } from '../understanding/ai-client.js';
import { SORT_SCHEMA, cleanSorted, sortSystem } from '../understanding/ai-sort.js';
import { offlineSort } from '../understanding/offline-sort.js';
import { quickParse } from '../understanding/quick-parse.js';
import { joinText, shortThing } from '../understanding/speech-text.js';

// Shared from another app (Share → NeuroPlan). A link becomes a small "look at it" to-do; text is sorted like a capture.
export function shared(text, subject) {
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

export async function sortDump() {
  const text = state.draft.trim();
  if (!text) { toast('Say or type something first.'); return; }
  state.pendingNote = '';
  const q = quickParse(text);
  if (q) { commitQuick(q.map(newItem), text); return; }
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
  state.pendingSaid = text;
  if (state.pending.length === 1 && state.pendingNote !== 'sorted offline') { const one = state.pending; state.pending = null; commitQuick(one, text); return; }
  save(); location.replace('#review');
}

export function handledMsg(it) {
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

export function commitQuick(items, said) {
  const before = snapshot();
  const added = addItems(items);
  keepWords(added, said);
  state.pending = null; state.draft = ''; state.draftAt = 0; save();
  location.replace('#today');
  const it = added[0];
  if (!it) { toast('You already have that.'); return; }
  undoable(handledMsg(it), before, it.kind === 'todo' && it.steps.length > 1 ? `<button data-a="go" data-v="p/${it.id}">Change</button>` : '');
}
