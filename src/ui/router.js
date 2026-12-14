// Which screen is showing, and drawing it.
import { SR, freshDraft, listening, setAutoSave, startListening, stopListening } from '../app/voice.js';
import { today } from '../core/dates.js';
import { freshFreeze, setFreshFreeze } from '../planning/roadmap.js';
import { tickWaits } from '../planning/today.js';
import { NATIVE } from '../platform/env.js';
import { save, state } from '../storage/store.js';
import { $ } from './dom.js';
import { vDump, vReview, vThinking } from './screens/capture.js';
import { vList, vRoutines } from './screens/lists.js';
import { vPlans } from './screens/overview.js';
import { vPath } from './screens/path.js';
import { vPrivacy, vSettings } from './screens/settings.js';
import { vToday } from './screens/today.js';
import { vWeek } from './screens/week.js';
import { vWelcome } from './screens/welcome.js';

// ---------- rendering ----------
let view = 'today', param = '';

export function go(v) { location.hash = v; }

export function route() {
  const h = location.hash.slice(1) || 'today';
  [view, param = ''] = h.split('/');
  // #talk (from a home-screen shortcut or widget): open the brain dump already listening.
  if (view === 'talk') { location.replace('#dump'); if (NATIVE) { freshDraft(); setAutoSave(!state.draft.trim()); startListening(); } return; }
  if (view !== 'dump') stopListening(); else freshDraft();
  render();
  window.scrollTo(0, 0);
  if (view !== 'dump') $('#main').focus({ preventScroll: true }); // screen readers hear the new screen
}

export let renderedDay = '';

export function render() {
  window.NPNative?.home?.(); // home-screen widgets follow what's on screen
  tickWaits();
  renderedDay = today();
  const empty = !state.items.length;
  const views = { today: empty ? vWelcome : vToday, dump: vDump, thinking: vThinking, review: vReview, plans: vPlans, week: vWeek, p: vPath, l: vList, routines: vRoutines, settings: vSettings, privacy: vPrivacy };
  try { $('#main').innerHTML = (views[view] || vToday)(); if (freshFreeze) { setFreshFreeze(false); save(); } }
  catch (err) {
    console.error(err);
    $('#main').innerHTML = `<h1>Something went wrong.</h1><p class="m">Your things are still saved.</p><button class="btn p" data-a="go" data-v="settings">Open settings</button>`;
  }
  const showNav = !(empty && view === 'today') && !['dump', 'thinking', 'review'].includes(view);
  $('#nav').hidden = !showNav;
  document.body.classList.toggle('has-nav', showNav);
  document.querySelectorAll('.nav [data-v]').forEach(b => b.classList.toggle('on', b.dataset.v === view || (view === 'p' && b.dataset.v === 'plans')));
  document.querySelectorAll('[data-w]').forEach(el => { el.style.width = Math.round(+el.dataset.w) + '%'; }); // CSP-safe widths
  document.querySelectorAll('[data-h]').forEach(el => el.style.setProperty('--h', el.dataset.h)); // the weekly card's bars
  // Only pop up the keyboard when the person chose to type (it would cover the screen while talking).
  if (view === 'dump' && (param === 'type' || !SR) && !listening) { const ta = $('#dumpText'); if (ta) { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); } }
}

export { view, param };
