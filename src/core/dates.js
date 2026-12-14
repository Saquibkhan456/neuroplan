// Days and clock times as plain strings ("2026-03-02", "18:00").

export const pad = n => String(n).padStart(2, '0');

export const dayKey = d => { d = new Date(d); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };

export const parseDay = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };

export const today = () => dayKey(Date.now());

export const addDays = (k, n) => { const d = parseDay(k); d.setDate(d.getDate() + n); return dayKey(d); };

export const daysBetween = (a, b) => Math.round((parseDay(b) - parseDay(a)) / 864e5);

export const isDay = k => typeof k === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(k) && !isNaN(parseDay(k));

export const isTime = t => typeof t === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(t);

export const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const WDL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export const niceDay = k => {
  const n = daysBetween(today(), k);
  if (n === 0) return 'today'; if (n === 1) return 'tomorrow'; if (n === -1) return 'yesterday';
  if (n > 1 && n < 7) return WD[parseDay(k).getDay()];
  return parseDay(k).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
};

export const niceTime = t => { if (!t) return ''; let [h, m] = t.split(':').map(Number); const ap = h >= 12 ? 'pm' : 'am'; h = h % 12 || 12; return m ? `${h}:${pad(m)} ${ap}` : `${h} ${ap}`; };

// The one thing to show on Today.
// (A reminder set for later today waits in the list until about half an hour before.)
export const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };

// ---------- planner: give today's things a time (plain code, no AI) ----------
// Free time = day start to day end, minus work, appointments and habits with a fixed time.
// Then up to 3 to-do steps, habits due today and up to 2 chores go into the first gap that suits them:
//  - lunch on work days takes one quick phone/computer step (a "quick win" slot)
//  - calls only 9:00–17:00, at most one a day (offices are open)
//  - errands only 8:30–20:00 (shops are open)
//  - after 20:00 only short, easy things (15 min or less)
//  - at most 3 hours of to-do work, 10 minutes between things, the rest of the day stays empty on purpose
export const toMin = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };

export const toHM = n => `${pad(Math.floor(n / 60))}:${pad(n % 60)}`;
