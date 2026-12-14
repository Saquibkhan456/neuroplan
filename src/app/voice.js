// Speech to text on the capture screen.
import { sortDump } from './capture.js';
import { save, state } from '../storage/store.js';
import { $ } from '../ui/dom.js';
import { view } from '../ui/router.js';
import { micStatusText } from '../ui/screens/capture.js';
import { toast } from '../ui/toast.js';
import { joinText, merge, shortThing } from '../understanding/speech-text.js';

// ---------- talking (browser speech recognition) ----------
// Tap the mic and it listens straight away; words appear in the box as you speak.
// Falls back to typing when the browser can't do speech (e.g. Firefox).
export const SR = window.SpeechRecognition || window.webkitSpeechRecognition;

let rec = null, listening = false, spoken = '', emptyRuns = 0, endWaiters = [];

// Quick capture: if you tapped the mic, said one short thing and stopped, it saves by itself (with Undo).
let autoSave = false, autoTimer = null;

export function setDraft(v) {
  state.draft = v; state.draftAt = Date.now(); save();
  const ta = $('#dumpText'); if (ta && ta.value !== v) { ta.value = v; ta.scrollTop = ta.scrollHeight; }
}

export function micUI() {
  const b = $('#micBtn'), s = $('#micStatus');
  if (b) { b.classList.toggle('on', listening); b.setAttribute('aria-pressed', String(listening)); }
  if (s) s.textContent = micStatusText();
}

// Leftover text from an earlier visit (over 6 hours old) is dropped, so each new brain dump starts clean.
// Recent text stays, so a ramble isn't lost if the app closes halfway through.
export const DRAFT_KEEP = 6 * 3600e3;

export function freshDraft() {
  if (state.draft && !listening && Date.now() - (state.draftAt || 0) > DRAFT_KEEP) { state.draft = ''; state.draftAt = 0; save(); }
}

export function startListening() {
  if (!SR) return false;
  if (listening) return true;
  listening = true; emptyRuns = 0; spoken = state.draft;
  session(); micUI();
  return true;
}

export function session() {
  let fin = '', interim = '', heard = false;
  const r = rec = new SR();
  r.lang = navigator.language || 'en-GB';
  r.continuous = true; r.interimResults = true;
  r.onresult = e => {
    if (rec !== r) return; // words arriving after you tapped Done or Cancel are ignored
    fin = ''; interim = '';
    for (let i = 0; i < e.results.length; i++) {
      const t = e.results[i][0].transcript.trim(); if (!t) continue;
      if (e.results[i].isFinal) fin = merge(fin, t); else interim = merge(interim, t);
    }
    heard = true;
    setDraft(joinText(spoken, merge(fin, interim)));
  };
  r.onerror = e => {
    const msg = { 'not-allowed': 'The microphone is blocked for this page. Allow it in your browser settings, or type instead.',
      'service-not-allowed': 'Talking isn’t available here. You can type instead.',
      'audio-capture': 'I couldn’t find a microphone. You can type instead.',
      network: 'Talking needs an internet connection. You can type instead.' }[e.error];
    if (msg) { listening = false; toast(msg); }
  };
  r.onend = () => {
    if (rec !== r) return;
    spoken = state.draft; // keep whatever was heard, even if it never became "final"
    emptyRuns = heard ? 0 : emptyRuns + 1;
    // Phones stop after a pause; keep listening until the person taps stop, but give up after a long silence.
    if (listening && heard && autoSave && view === 'dump' && shortThing(state.draft)) {
      // One short thing and a pause: finish and save it, unless they tap the mic again within a moment.
      listening = false; rec = null; micUI();
      const s = $('#micStatus'); if (s) s.textContent = 'Got it. Saving… (tap the mic to keep talking)';
      const said = state.draft; clearTimeout(autoTimer);
      autoTimer = setTimeout(() => { if (!listening && view === 'dump' && state.draft === said) { autoSave = false; sortDump(); } }, 1400);
      endWaiters.splice(0).forEach(f => f());
      return;
    }
    if (listening && emptyRuns < 2 && !document.hidden) { try { session(); return; } catch {} }
    if (listening && emptyRuns >= 2) toast('Paused. Tap the mic to keep talking.');
    listening = false; rec = null; micUI();
    endWaiters.splice(0).forEach(f => f());
  };
  try { r.start(); } catch { listening = false; rec = null; }
}

// Stops listening; resolves once the last words have arrived (or after 1.5 s).
export function stopListening() {
  if (!listening && !rec) return Promise.resolve();
  listening = false; micUI();
  const r = rec;
  return new Promise(res => {
    // After this resolves, that session can no longer change the text (see onresult).
    const done = () => { if (rec === r) rec = null; res(); };
    endWaiters.push(done); setTimeout(done, 1500);
    try { r?.stop(); } catch { done(); }
  });
}

export { rec, listening, spoken, emptyRuns, endWaiters, autoSave, autoTimer };
export const setAutoSave = v => { autoSave = v; };
