// Calendar, nudges and hours.
import { exportDay, ics, loopEvent } from '../../app/calendar.js';
import { nudgesOn } from '../../app/nudges.js';
import { isTime, today } from '../../core/dates.js';
import { usedNotes } from '../../domain/schema.js';
import { NATIVE } from '../../platform/env.js';
import { buildIcs, download } from '../../platform/files.js';
import { BRAND_OK } from '../../app/nudge-health.js';
import { find } from '../../storage/items.js';
import { save, state } from '../../storage/store.js';
import { $ } from '../dom.js';
import { render } from '../router.js';
import { closeSheet, sheet } from '../sheet.js';
import { nudgeSheet } from '../sheets/nudges.js';
import { daySheet, planSheet } from '../sheets/reminders.js';
import { toast } from '../toast.js';

export const remindersActions = {
    ics: el => ics(find(el.dataset.id)),
    plan: () => planSheet(),
    remind: () => exportDay(),
    ntest: () => window.NPNative.test().then(() => {
      closeSheet(); toast('A test nudge is coming in 10 seconds.');
      // Then ask, so a silent failure doesn't stay hidden.
      setTimeout(() => { if (document.hidden || !$('#sheet').hidden || !$('#focus').hidden) return;
        sheet(`<h2>Did your phone buzz?</h2><div class="duo"><button class="btn p" data-a="nyes">Yes ✓</button><button class="btn" data-a="nno">No</button></div>`); }, 16e3);
    }).catch(() => toast('Couldn’t send a test nudge.')),
    nyes: () => { closeSheet(); toast('Great. Nudges can reach you.'); },
    nno: () => nudgeSheet('Let’s check the switches. If all are ticked, restarting the phone often fixes it.'),
    nudgeset: () => nudgeSheet(),
    nfix: el => { const w = el.dataset.w; if (w === 'notes' && !state.nudges) { nudgesOn(); return; } window.NPNative.fix(w); },
    nbrandok: () => { localStorage.setItem(BRAND_OK, '1'); nudgeSheet(); },
    day: () => daySheet(false),
    wday: el => { const on = !el.classList.contains('on'); el.classList.toggle('on', on); el.setAttribute('aria-pressed', String(on)); },
    daysave: el => {
      const v = id => $(id)?.value || '', start = v('#dStart'), end = v('#dEnd'), ws = v('#wStart'), we = v('#wEnd'), ls = v('#lStart'), le = v('#lEnd');
      if (![start, end, ws, we].every(isTime)) { toast('Please fill in all four times.'); return; }
      if (end <= start && end > '05:00') { toast('The day has to end after it starts (or by 5 am, for night owls).'); return; } // ending at 1:30 am is fine
      if (we <= ws) { toast('Work has to end after it starts.'); return; }
      if (ls && (!isTime(le) || le <= ls)) { toast('Lunch has to end after it starts.'); return; }
      const workDays = [...document.querySelectorAll('.sheet-body [data-a="wday"].on')].map(b => +b.dataset.d).sort();
      state.day = { set: true, start, end, workStart: ws, workEnd: we, workDays, lunchStart: isTime(ls) ? ls : '', lunchEnd: isTime(le) ? le : '13:00' }; save();
      if (el.dataset.then) planSheet(); else { closeSheet(); render(); toast('Saved.'); }
    },
    loop: () => { download(buildIcs([loopEvent()]), 'neuroplan-daily-nudge.ics'); state.loopAdded = true; save(); toast('Open the downloaded file and add it to your calendar.'); },
    'ai-forget': () => { state.ai = { ...state.ai, enabled: false, key: '' }; save(); render(); toast('Key removed from this phone.'); },
    export: () => {
      const text = JSON.stringify({ ...state, notes: usedNotes(state.notes, state.items), ai: { ...state.ai, key: '' } }, null, 2), name = `neuroplan-backup-${today()}.json`;
      if (NATIVE) window.NPNative.shareFile(name, text).catch(() => toast('Couldn’t save the backup.'));
      else download(new Blob([text], { type: 'application/json' }), name);
    },
};
