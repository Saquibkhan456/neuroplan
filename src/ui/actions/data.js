// Backups and erasing.
import { niceDay } from '../../core/dates.js';
import { cap1, esc } from '../../core/text.js';
import { defaults, sanitizeState } from '../../domain/schema.js';
import { KEY, readBackups, save, setState, state } from '../../storage/store.js';
import { go, render } from '../router.js';
import { closeSheet, sheet } from '../sheet.js';
import { toast } from '../toast.js';

export const dataActions = {
    backups: () => {
      const list = readBackups();
      sheet(`<h2>Go back to an earlier day</h2><p class="m small">NeuroPlan saves a copy each day, for 7 days. Pick how things were at the start of that day. You can undo it.</p>
        ${list.map((b, i) => `<button class="btn" data-a="restore" data-i="${i}">${esc(cap1(niceDay(b.day)))} · ${b.n} thing${b.n === 1 ? '' : 's'}</button>`).join('')}
        <button class="btn g" data-a="close">Close</button>`);
    },
    restore: el => {
      const b = readBackups()[+el.dataset.i]; if (!b) return;
      const prev = JSON.stringify(state), key = state.ai.key, clean = sanitizeState(b.state);
      const events = state.events.filter(e => e.at < new Date(`${b.day}T00:00`).getTime()); // history goes back too
      setState({ ...clean, events, ai: { ...clean.ai, key } }); save(); closeSheet(); go('today'); render();
      toast(`Back to how things were at the start of ${niceDay(b.day)}.`, () => { setState(JSON.parse(prev)); save(); render(); });
    },
    reset: () => { if (confirm('Erase everything on this phone? The automatic backups from the last 7 days stay, in Settings → Backup.')) { localStorage.removeItem(KEY); setState(defaults()); go('today'); render(); } },
};
