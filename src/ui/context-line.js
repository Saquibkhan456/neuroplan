// One quiet line on the Today card when an appointment is close.
import { getContext } from '../context/context.js';
import { niceTime } from '../core/dates.js';
import { esc } from '../core/text.js';
import { state } from '../storage/store.js';

const SOON = 120; // minutes: further away than this is not worth mentioning

export function contextLine(stepMin) {
  const c = getContext(state);
  if (!c.next || c.minutesToNext > SOON) return '';
  const what = `${esc(c.next.title)} at ${niceTime(c.next.time)}`;
  if (stepMin <= c.room) return `<p class="m small ahead">${what}, in ${c.minutesToNext} min. This fits.</p>`;
  return `<p class="m small ahead">${what}, in ${c.minutesToNext} min. This may not fit. Starting still counts.${c.room >= 5 ? ' <button class="link inline" data-a="quick">Something short</button>' : ''}</p>`;
}
