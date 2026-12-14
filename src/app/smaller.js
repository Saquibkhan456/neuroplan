// Makes a much-postponed step smaller.
import { curStep } from '../domain/rules.js';
import { save, state } from '../storage/store.js';
import { render } from '../ui/router.js';
import { toast } from '../ui/toast.js';
import { HAIKU, aiOn, aiRequest } from '../understanding/ai-client.js';
import { LOOK, SMALL_SCHEMA } from '../understanding/ai-smaller.js';

export async function makeSmaller(t) {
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
