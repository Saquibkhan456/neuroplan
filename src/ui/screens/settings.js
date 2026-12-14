// Settings and privacy.
import { VERSION } from '../../app/version.js';
import { WD, niceTime } from '../../core/dates.js';
import { esc } from '../../core/text.js';
import { NATIVE } from '../../platform/env.js';
import { readBackups, state } from '../../storage/store.js';
import { aiCost } from '../../understanding/ai-client.js';

export function vSettings() {
  const a = state.ai;
  return `<h1>Settings</h1>
    <div class="box"><h2>AI helper</h2>
      <p class="m small">Sorts your brain dump and breaks things into small steps. Off means everything stays on this phone and a simpler offline sorter is used.</p>
      <label class="toggle"><input type="checkbox" ${a.enabled ? 'checked' : ''} data-change="ai-on"><span><b>Use the AI helper</b></span></label>
      ${a.enabled ? (a.key
        ? `<p>🔑 Key saved on this phone (ending …${esc(a.key.slice(-4))}).</p><button class="btn danger" data-a="ai-forget">Remove key</button>`
        : `<label class="field">Your Claude API key<input type="password" autocomplete="off" spellcheck="false" placeholder="sk-ant-…" data-change="ai-key"></label>
           <p class="m small">Stored only on this phone. Never put it in GitHub or send it to anyone.</p>`) : ''}
      ${a.inTok ? `<p class="m small">Used so far: about $${aiCost().toFixed(3)} (estimate).</p>` : ''}
    </div>
    <div class="box"><h2>Reminders</h2><p class="m small">${esc(dayLine())}</p>
      <button class="btn" data-a="day">Change my hours</button>
      ${NATIVE ? `<label class="toggle"><input type="checkbox" ${state.nudges ? 'checked' : ''} data-change="nudges"><span><b>Nudges</b><br><small>One morning buzz, plus times you set</small></span></label>
        ${state.nudges ? `<button class="btn g" data-a="nudgeset">Check nudges can reach you</button>` : ''}`
      : `<button class="btn g" data-a="loop">Add the daily “set reminders” nudge again</button>`}
    </div>
    <div class="box"><h2>Backup</h2><p class="m small">Saves everything except your key to a file.</p>
      <button class="btn" data-a="export">Save a backup file</button>
      ${readBackups().length ? `<button class="btn g" data-a="backups">Go back to an earlier day</button>` : ''}
      <label class="btn">Load a backup file<input type="file" accept="application/json" data-change="import" hidden></label>
    </div>
    <div class="box"><h2>After a step</h2>
      <label class="field">When you finish a piece<select data-change="after">
        ${[['ask', 'Ask me (keep going, or back to the plan)'], ['go', 'Always keep going'], ['back', 'Always back to the plan']].map(([v, l]) => `<option value="${v}" ${(localStorage.getItem(AFTER_KEY) || 'ask') === v ? 'selected' : ''}>${l}</option>`).join('')}
      </select></label></div>
    <div class="box"><h2>Privacy</h2><p class="m small">No account, no ads, no tracking.</p><button class="btn g" data-a="go" data-v="privacy">What stays on this phone</button>${state.notes.length ? `<button class="btn g" data-a="forgetall">Delete my saved words</button>` : ''}</div>
    <div class="box"><h2>Start fresh</h2><button class="btn danger" data-a="reset">Erase everything on this phone</button></div>
    <p class="m small">NeuroPlan v${VERSION}</p>`;
}

// One plain screen: where each kind of data goes. Only true statements; keep in step with the CSP (connect-src).
export function vPrivacy() {
  return `<button class="link" data-a="go" data-v="settings" aria-label="Back to settings">‹ Settings</button>
    <h1>Your privacy</h1><div class="privacy">
    <h2>Stays on this phone</h2><p class="m">Everything you save: plans, routines, lists, what you’ve done, and the words you used to add them (you can delete those). There’s no account and no NeuroPlan server. No ads, no tracking, no analytics.</p>
    <h2>Talking</h2><p class="m">When you tap the mic, your phone’s own speech service turns your voice into text${NATIVE ? ' (on most phones that’s Google’s)' : ' (in Chrome, that’s Google’s)'}. Only the words come back to NeuroPlan.</p>
    <h2>The AI helper</h2><p class="m">${state.ai.enabled ? 'It’s on.' : 'It’s off.'} When it’s on, what you say or type to be sorted, and steps to break down, go to Anthropic (the makers of Claude) with your own key. The key stays on this phone. When it’s off, nothing leaves the phone.</p>
    <h2>Backups</h2><p class="m">A copy is kept on this phone each day. A backup file goes only where you choose to save or send it.</p>
    <h2>Take it with you, or delete it</h2><p class="m">Save a backup file to keep everything. Erase everything removes it all from this phone.</p>
    <button class="btn" data-a="export">Save a backup file</button><button class="btn g" data-a="go" data-v="settings">Back to settings</button></div>`;
}

export const AFTER_KEY = 'neuroplan.after'; // after a step: ask (default) | go (keep going) | back (back to the plan)

// ---------- reminders: preview the day, set hours ----------
export function dayLine() {
  const D = state.day, w = D.workDays.join(',');
  const days = w === '1,2,3,4,5' ? 'Mon–Fri' : !D.workDays.length ? 'no work days' : [1, 2, 3, 4, 5, 6, 0].filter(d => D.workDays.includes(d)).map(d => WD[d]).join(' ');
  return `Awake ${niceTime(D.start)}–${niceTime(D.end)} · work ${niceTime(D.workStart)}–${niceTime(D.workEnd)}, ${days}${D.lunchStart ? ` · lunch ${niceTime(D.lunchStart)}` : ''}`;
}
