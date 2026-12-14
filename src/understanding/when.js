// Reads days, dates and times out of plain words.
import { WDL, addDays, dayKey, isDay, nowMin, pad, parseDay, toMin, today } from '../core/dates.js';

// Pulls "at 6", "tomorrow", "in 20 minutes", "tonight" out of a sentence.
export function parseWhen(text) {
  let s = ' ' + text + ' ', date = null, time = null;
  const cut = re => { const m = s.match(re); if (m) s = s.replace(m[0], ' '); return m; };
  const rel = cut(/\s(?:in)\s+(an?|half an?|\d+)\s+(min(?:ute)?s?|hours?|hrs?)\b/i);
  if (rel) {
    const n = /half/i.test(rel[1]) ? 0.5 : /^an?$/i.test(rel[1]) ? 1 : +rel[1], mins = /^h/i.test(rel[2]) ? n * 60 : n;
    const d = new Date(Date.now() + Math.round(mins) * 60e3); date = dayKey(d); time = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }
  const dm = cut(/\s(?:on\s+)?(today|tonight|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i);
  if (dm && !date) {
    const w = dm[1].toLowerCase();
    if (w === 'today' || w === 'tonight') date = today(); else if (w === 'tomorrow') date = addDays(today(), 1);
    else { const t = WDL.map(x => x.toLowerCase()).indexOf(w); date = addDays(today(), (t - new Date().getDay() + 7) % 7 || 7); }
    if (w === 'tonight') time = '20:00';
  }
  if (!date) { const md = monthDay(s); if (md) { date = md.k; s = s.replace(md.words, ' ').replace(/\s(by|on|before|due)\s+(?=\s|$)/i, ' '); } } // "by the 20th"
  const part = cut(/\s(?:this |in the |tomorrow )?(morning|afternoon|evening)\b/i);
  const tm = cut(/\s(?:at\s+)?(\d{1,2})(?::|\.)?(\d{2})?\s*(am|pm|a\.m\.|p\.m\.)(?=\s)|\sat\s+(\d{1,2})(?::|\.)?(\d{2})?\b|\sat\s+(noon|midday)\b/i);
  if (tm && !rel) {
    if (tm[6]) time = '12:00';
    else {
      let h = +(tm[1] || tm[4]), m = +(tm[2] || tm[5] || 0); const ap = (tm[3] || '').replace(/\./g, '').toLowerCase();
      if (ap === 'pm' && h < 12) h += 12; if (ap === 'am' && h === 12) h = 0;
      if (!ap && (h >= 1 && h <= 7 || (part && /afternoon|evening/i.test(part[1]) && h < 12))) h += 12;
      time = `${pad(Math.min(23, h))}:${pad(Math.min(59, m))}`;
    }
  } else if (part && !time) time = { morning: '09:00', afternoon: '15:00', evening: '19:00' }[part[1].toLowerCase()];
  if (time && !date) date = toMin(time) > nowMin() ? today() : addDays(today(), 1); // "at 6" already gone: tomorrow
  const rest = s.replace(/\s{2,}/g, ' ').replace(/\s+(on|at|by|for)\s*$/i, '').trim();
  return { date, time, rest };
}

// "the 20th", "20th", "20 Dec", "December 20": the next such day, as YYYY-MM-DD (plus the words matched).
export const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

export const MON = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';

export const MDATE = new RegExp(`\\b(?:the\\s+)?(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MON}\\b|\\b${MON}\\s+(?:the\\s+)?(\\d{1,2})(?:st|nd|rd|th)?\\b|\\b(?:the\\s+)?(\\d{1,2})(?:st|nd|rd|th)\\b`, 'i');

export function monthDay(text) {
  const m = String(text).match(MDATE); if (!m) return null;
  const d = +(m[1] || m[4] || m[5]), mon = m[2] || m[3];
  if (!d || d > 31) return null;
  const now = parseDay(today()); let y = now.getFullYear(), mo = mon ? MONTHS.indexOf(mon.slice(0, 3).toLowerCase()) : now.getMonth();
  const key = () => `${y}-${pad(mo + 1)}-${pad(d)}`;
  if (key() < today()) { if (mon) y++; else if (++mo > 11) { mo = 0; y++; } } // already gone: next month / next year
  return isDay(key()) ? { k: key(), words: m[0] } : null;
}

export const WEEKDAY_RE = /\b(?:on\s+)?(today|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i;

export const dayFromWord = w => { w = w.toLowerCase(); if (w === 'today') return today(); if (w === 'tomorrow') return addDays(today(), 1); const t = WDL.map(x => x.toLowerCase()).indexOf(w); return addDays(today(), (t - new Date().getDay() + 7) % 7 || 7); };

// Take "due Friday", "by the 20th", "on Tuesday" out of a title.
export const dropDate = (r, words) => {
  if (words) r = r.replace(new RegExp(`\\s*\\b(?:due|by|before|on|for|deadline(?: is)?)?\\s*(?:on\\s+)?${words.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i'), ' ');
  return r.replace(/\s*\b(?:due|by|before|deadline(?: is)?)?\s*(?:on\s+)?(?:this\s+|next\s+)?(today|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i, ' ').replace(/\s+(due|by|before)\s*$/i, '').replace(/\s+(is|are|was)\s*$/i, '').replace(/^(the|my)\s+/i, '').replace(/\s{2,}/g, ' ').trim();
};
