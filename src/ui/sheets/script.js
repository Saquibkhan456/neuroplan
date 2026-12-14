// "Help me say it".
import { esc } from '../../core/text.js';
import { curStep } from '../../domain/rules.js';
import { $ } from '../dom.js';
import { sheet } from '../sheet.js';

// ---------- "Help me say it": a fill-in script for calls, emails and texts ----------
export const MYNAME = 'neuroplan.myname';

export let scCall = true;

export function scriptSheet(t) {
  const s = curStep(t); if (!s) return;
  scCall = /\b(call|ring|phone)\b/i.test(s.t);
  const inFocus = !$('#focus').hidden, box = inFocus && $('#fscript'); // over the timer: show it right there, under the clock
  const html = `<div class="script"><h2>${scCall ? 'What to say' : 'What to write'}</h2><p class="m small">Fill in what you know. Skip the rest.</p>
    <label class="field">Your name<input id="scName" maxlength="60" value="${esc(localStorage.getItem(MYNAME) || '')}"></label>
    <label class="field">It’s about<input id="scAbout" maxlength="120" value="${esc(aboutOf(t.title))}"></label>
    <label class="field">Reference or account number (optional)<input id="scRef" maxlength="60"></label>
    <label class="field">What you need<input id="scNeed" maxlength="160" placeholder="to change my address"></label>
    <div id="scSay"></div>
    <button class="btn g" data-a="sccopy">Copy</button>${box ? '' : '<button class="btn p" data-a="close">Okay</button>'}</div>`;
  if (box) { box.innerHTML = html; box.hidden = false; $('#fscriptbtn')?.remove(); } else sheet(html);
  scriptFill();
}

// "Sort the bank account" → "my bank account": what you'd really say on the phone.
export const aboutOf = t => { const x = t.replace(/^(sort( out)?|call|ring|phone|email|e-mail|text|message|write to|reply to|pay|renew|fix|book|cancel|change|update|ask( about)?|chase( up)?|check( on)?|get|send|deal with)\s+/i, '');
  return x === t ? t : x.replace(/^(the|a|an)\s+/i, 'my '); };

export function scriptLines() {
  const v = id => ($('#' + id)?.value || '').trim(), name = v('scName'), about = v('scAbout'), ref = v('scRef'), need = v('scNeed').replace(/[.!]+$/, '');
  if (name) localStorage.setItem(MYNAME, name);
  return (scCall
    ? [name ? `Hi, my name is ${name}.` : 'Hi.', about && `I’m calling about ${about}.`, ref && `My reference is ${ref}.`, need && `I’d like ${need}.`, 'What happens next?', 'Thanks. Can I take your name, in case I call back?']
    : ['Hi,', about && `${name ? `My name is ${name}, and I’m` : 'I’m'} writing about ${about}.`, ref && `My reference is ${ref}.`, need && `I’d like ${need}.`, 'Could you tell me what happens next?', name ? `Thank you, ${name}` : 'Thank you']).filter(Boolean);
}

export function scriptFill() { const el = $('#scSay'); if (el) el.innerHTML = scriptLines().map(l => `<p class="say">${esc(l)}</p>`).join(''); }
