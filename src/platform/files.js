// Calendar files and downloads.
import { pad, parseDay } from '../core/dates.js';

// ---------- calendar file ----------
// One calendar file holding any number of events, each with an alarm.
// ev: { uid, date, time (or null = all day), min, title, desc?, alarm (minutes before), rrule? }
export const appUrl = () => location.href.split('#')[0];

export function buildIcs(evs) {
  const f = d => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
  const utc = d => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, ''); // DTSTAMP must be UTC
  const txt = s => String(s).replace(/[\\;,]/g, c => '\\' + c).replace(/\n/g, '\\n');
  // Long lines must be folded (continuation lines start with a space).
  const fold = l => { const cp = [...l], out = []; for (let i = 0; i < cp.length; i += 60) out.push((i ? ' ' : '') + cp.slice(i, i + 60).join('')); return out.join('\r\n'); };
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//NeuroPlan//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
  for (const e of evs) {
    const st = parseDay(e.date);
    if (e.time) { const [h, m] = e.time.split(':').map(Number); st.setHours(h, m); }
    const en = new Date(st.getTime() + (e.min || 60) * 60e3);
    lines.push('BEGIN:VEVENT', `UID:${e.uid}@neuroplan`, `DTSTAMP:${utc(new Date())}`,
      e.time ? `DTSTART:${f(st)}` : `DTSTART;VALUE=DATE:${e.date.replace(/-/g, '')}`, e.time ? `DTEND:${f(en)}` : '',
      e.rrule ? `RRULE:${e.rrule}` : '', `SUMMARY:${txt(e.title)}`, e.desc ? `DESCRIPTION:${txt(e.desc)}` : '', `URL:${appUrl()}`,
      'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${txt(e.title)}`, `TRIGGER:${e.alarm ? `-PT${e.alarm}M` : 'PT0M'}`, 'END:VALARM',
      ...(e.again ? ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${txt('Still a good time? ' + e.title)}`, `TRIGGER:PT${e.again}M`, 'END:VALARM'] : []), 'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return new Blob([lines.filter(Boolean).map(fold).join('\r\n')], { type: 'text/calendar' });
}

// Calm-coach event text: what to do, how long, permission to stop, why it matters, a way back to the app.
export function eventText(p) {
  const lines = [
    p.kind === 'habit' ? `${p.note || 'The tiny version counts.'}` : p.kind === 'chore' ? `${p.note}.` : `Just ${p.min} minutes. You can stop after.`,
    p.why ? `Why: ${p.why}` : '',
    p.kind === 'todo' && p.note ? `Part of: ${p.note}` : '',
    p.lunch ? 'A quick one for your lunch break.' : '',
    `Done, or need another time? ${appUrl()}#today`,
  ];
  return { title: `${p.min} min · ${p.title}`, desc: lines.filter(Boolean).join('\n') };
}

export function download(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); }
