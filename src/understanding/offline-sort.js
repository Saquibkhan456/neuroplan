// Sorts a longer ramble without AI.
import { pad, today } from '../core/dates.js';
import { cap1, plainQuotes } from '../core/text.js';
import { newItem } from '../domain/factory.js';
import { listTitle, quickParse, splitList } from './quick-parse.js';
import { WEEKDAY_RE, dayFromWord, dropDate, monthDay } from './when.js';

// Feelings and things that already happened aren't tasks: "I overslept again", "I'm so tired".
export const FEEL = /^(i(\s*'?m|\s+am)\s+(so\s+|really\s+|always\s+|just\s+)?(tired|exhausted|stressed|anxious|overwhelmed|sad|behind|useless|bored|lost|stuck|annoyed|frustrated|fed up)|i\s+(overslept|keep|always|never|didn'?t|can'?t|couldn'?t|hate|missed|messed|feel|felt|was|slept|woke)\b|ugh\b|feeling\b|so tired\b)/i;

export const WANTS = /\b(need|have|got|should|must|want|gotta|has)\s+to\b|\bforgot to\b/i;

export const CHORE_RE = /\b(laundry|dishes|wash(ing)? up|hoover|vacuum|tidy|clean|bins?|rubbish|trash|bedsheets|sheets|food shop|iron(ing)?|water the plants)\b/;

export const FOOD = /^(bread|milk|eggs?|butter|cheese|rice|pasta|coffee|tea|sugar|flour|bananas?|apples?|oranges?|fruit|veg|vegetables|chicken|meat|fish|yogh?urt|cereal|juice|water|onions?|potato(es)?|tomato(es)?|toilet (roll|paper)|bin bags|shampoo|soap|toothpaste|nappies|oat milk|beans|crisps|biscuits)$/i;

export const VERB_START = /^(i|we|you|he|she|they|it|then|also|so|ok|okay|need|have|call|ring|phone|email|book|pay|buy|get|go|do|make|send|text|fix|clean|finish|start|write|check|cancel|renew|apply|pick|take|put|sort|find|read|reply|order|wash|tidy|remember|don'?t|meet|see|visit|return|post|print|ask|tell|grab|look|work|study|learn)\b/i;

// A short noun after "and" ("bread and milk") belongs with what came before it.
export const nounish = b => b.split(/\s+/).length <= 3 && !VERB_START.test(b) && !/\d/.test(b) && !WEEKDAY_RE.test(b) && !CHORE_RE.test(b.toLowerCase());

export function offlineSort(text) {
  text = plainQuotes(text);
  // Speech comes without punctuation, so for talked text also split on "and / then".
  const spoken = (text.match(/[,.;!?\n]/g) || []).length < text.split(/\s+/).length / 12;
  const FILL = /^(ok(ay)? so|ok(ay)?|so|um+|uh+|well|and|oh|also|i (really )?(need|have|want|should|must) to|i('ve| have) got to|remember to|don'?t forget to|need to|gotta)(\s+|$)/i;
  const strip = s => { let p; do { p = s; s = s.replace(FILL, '').trim(); } while (s !== p); return s.replace(/\s+(someday|some day|one day)$/i, ''); };
  const parts = [];
  for (const c of text.replace(/\b(oh and|and also|also|plus)\b/gi, ',').split(/[\n,;.!?]+/)) {
    const bits = (spoken ? c.split(/\b(?:and|then)\b/i) : c.split(/\band\b(?= i\b)/i)).map(b => b.trim()).filter(Boolean);
    bits.forEach((b, i) => {
      const prev = parts[parts.length - 1];
      if (i > 0 && prev && nounish(b) && (nounish(prev) || /^(buy|get|grab|pick up)\s+\S+(\s+\S+){0,3}$/i.test(strip(prev)))) parts[parts.length - 1] = `${prev} and ${b}`;
      else parts.push(b);
    });
  }
  const out = [];
  for (const raw of parts.filter(s => s.length > 2)) {
    const q = quickParse(raw); if (q) { out.push(...q); continue; }
    const s = raw.toLowerCase(); let title = cap1(strip(raw));
    if (!title) continue;
    const plain = raw.trim().replace(/^(ok(ay)? so|so|um+|uh+|well|and|oh)\s+/i, '');
    // "I forgot to pay rent" is a to-do: pay rent.
    const forgot = plain.match(/^i\s+(?:forgot to|keep forgetting to|still haven'?t|haven'?t)\s+(.+?)(?:\s+yet)?$/i);
    if (forgot) { out.push({ kind: 'todo', title: cap1(forgot[1]) }); continue; }
    const dayM = s.match(WEEKDAY_RE), md = dayM ? null : monthDay(raw);
    const timeM = s.match(/\b(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b|\bat\s+(\d{1,2})(?::(\d{2}))?\b/);
    const date = dayM ? dayFromWord(dayM[1]) : md ? md.k : null;
    // Feelings get written down (so they're out of your head), not turned into tasks.
    if (FEEL.test(plain) && !WANTS.test(plain) && !date && !timeM) { out.push({ kind: 'park', title: cap1(plain), worry: true }); continue; }
    let clock = null;
    if (timeM) {
      let h = +(timeM[1] || timeM[4]), m = +(timeM[2] || timeM[5] || 0); const ap = timeM[3];
      if (ap === 'pm' && h < 12) h += 12; if (ap === 'am' && h === 12) h = 0; if (!ap && h >= 1 && h <= 7) h += 12;
      clock = `${pad(Math.min(23, h))}:${pad(Math.min(59, m))}`;
    }
    const noTime = r => r.replace(/\b(at\s+)?\d{1,2}(:\d{2})?\s*(am|pm)?\b/i, '');
    const isHabit = /\b(every ?day|daily|each day|every (morning|night|evening|week)|more often|regularly|habit|gym|exercise|work ?out|run(ning)?|walk|stretch|meditat|pray|read)\b/.test(s);
    const worry = /\b(worried|worry|stressed|anxious|nervous|scared)\b/.test(s);
    const shop = strip(raw).replace(/^(buy|get|grab|pick up)\s+/i, ''), food = splitList(shop);
    if (timeM && !isHabit && (dayM || md || /appointment|dentist|doctor|meeting|interview|call with|dinner|class/.test(s))) {
      title = cap1(strip(noTime(dropDate(raw, md?.words)))) || 'Appointment';
      out.push({ kind: 'event', title, date: date || today(), time: clock });
    } else if (worry && (date || /\b(due|deadline|by)\b/.test(s))) {
      // A worry with a deadline hides a real to-do: "stressed about the tax return due Friday".
      title = cap1(strip(dropDate(raw, md?.words)).replace(/^(i(\s*'?m|\s+am)\s+)?(really\s+|so\s+|a bit\s+)?(worried|stressed|anxious|nervous|scared)\s+(about|that|of)\s+(my\s+|the\s+)?/i, '').replace(/\s+(is|are)$/i, ''));
      out.push({ kind: 'todo', title: title || cap1(strip(raw)), due: date });
    } else if (/\b(maybe|someday|some day|one day|idea|worried|worry|stressed|anxious|nervous|scared)\b/.test(s)) {
      out.push({ kind: 'park', title: title.replace(/^(maybe|someday)\s+/i, ''), worry });
    } else if (food.length && food.every(x => FOOD.test(x))) {
      out.push({ kind: 'list', title: listTitle('groceries'), items: food }); // "bread and milk" goes on the shopping list
    } else if (CHORE_RE.test(s)) {
      const every = /dish|wash(ing)? up/.test(s) ? 1 : /laundry/.test(s) ? 5 : /sheet/.test(s) ? 14 : 7;
      out.push({ kind: 'chore', title: title.replace(/\s+is piling up|\s+piling up/i, ''), every, enough: /laundry/.test(s) ? '1 load' : '10 minutes' });
    } else if (isHabit) {
      const t = clock ? cap1(strip(noTime(raw)).replace(/\s{2,}/g, ' ').trim()) : title;
      out.push({ kind: 'habit', title: t.replace(/\s+(more( often)?|every ?day|daily|properly|regularly)\b/gi, ''), tiny: 'just 2 minutes', time: clock });
    } else {
      out.push({ kind: 'todo', title: date ? cap1(strip(dropDate(raw, md?.words))) || title : title, due: date });
    }
  }
  return out.map(newItem);
}
