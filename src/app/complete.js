// Done: change the data, save, show it.
import { record } from '../learning/history.js';
import { completeStep } from '../action/complete.js';
import { quick } from '../action/time-suggestions.js';
import { today } from '../core/dates.js';
import { curStep } from '../domain/rules.js';
import { countToday } from '../planning/today.js';
import { find } from '../storage/items.js';
import { save, snapshot, state } from '../storage/store.js';
import { $ } from '../ui/dom.js';
import { render } from '../ui/router.js';
import { AFTER_KEY } from '../ui/screens/settings.js';
import { setPendingUndo } from '../ui/sheet.js';
import { showDoneCard } from '../ui/sheets/done-card.js';
import { openFocus } from '../ui/sheets/focus.js';
import { toast, undoBar, undoable } from '../ui/toast.js';

// Mark a pick as done (or "made a start", which also counts as a win).
export function completePick(p, started, took) {
  const it = find(p.id); if (!it) return;
  const k = today(), before = snapshot();
  if (p.type === 'todo' && !started) { finishStep(it, took); return; }
  if (p.type === 'todo') { it.skips = 0; const s = curStep(it); if (s && took >= 1) s.spent = (s.spent || 0) + took; record('started', it, s, { minutes: took }); }
  if (p.type === 'chore') { it.prev = it.last; it.last = k; }
  if (p.type === 'habit') { it.log = it.log || {}; it.log[k] = 1; }
  if (p.type !== 'todo') record('done', it, null, { minutes: took });
  countToday().n++; save(); render();
  undoable(started ? 'Good start. That counts.' : 'Done. That counts.', before);
}

export function finishStep(t, took) {
  const before = snapshot();
  const r = completeStep(t, took); if (!r) return;
  const { from, to, nx, multi } = r;
  save(); render();
  const undo = () => { const b = JSON.parse(before); state.items = b.items; state.today = b.today; state.events = b.events; save(); render(); };
  if (quick) { toast('Done. That counts.', undo); return; } // "I have some time" shows its own next sheet
  // One calm card, at most 2 choices: keep going on THIS task, or back to the plan. Undo is a small bar, not a button here.
  // It closes by itself after a few seconds if nothing is tapped. Keeping going is a bonus: the roadmap re-spreads the rest.
  const after = localStorage.getItem(AFTER_KEY) || 'ask';
  $('#toast').hidden = true;
  if (after === 'back') { toast(multi ? `${t.title}: ${from}% → ${to}%` : 'That counts.'); undoBar(undo); return; } // toast first: it would clear the undo
  if (nx && !nx.wait && after === 'go') { undoBar(undo); openFocus(t); return; }
  setPendingUndo(undo); // the card already says it's done: the "Done ✓ · Undo" bar waits until the card closes
  showDoneCard(t, r);
}
