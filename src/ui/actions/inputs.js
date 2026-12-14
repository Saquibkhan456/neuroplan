// Changes to fields (data-change="…").
import { nudgesOn } from '../../app/nudges.js';
import { isDay, isTime } from '../../core/dates.js';
import { cap1, clampInt } from '../../core/text.js';
import { sanitizeState } from '../../domain/schema.js';
import { track } from '../../planning/explain.js';
import { find } from '../../storage/items.js';
import { save, setState, state } from '../../storage/store.js';
import { render } from '../router.js';
import { AFTER_KEY } from '../screens/settings.js';
import { fixSheet } from '../sheets/edit.js';
import { toast } from '../toast.js';

export const C = {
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
      setState({ ...clean, ai: { ...clean.ai, key } }); save(); render(); toast(`Backup loaded (${state.items.length} things).`);
    } catch { toast('That file isn’t a NeuroPlan backup.'); }
    finally { el.value = ''; } // so the same file can be picked again
  },
};
