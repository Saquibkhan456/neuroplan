// The vocabulary: kinds of things, places, and reasons for "Not now".

export const KINDS = {
  habit: { label: 'Habits', hint: 'every day or week', one: 'Habit' },
  chore: { label: 'Chores', hint: 'keep things running', one: 'Chore' },
  todo: { label: 'To-dos & projects', hint: '', one: 'To-do' },
  event: { label: 'Appointments', hint: '', one: 'Appointment' },
  list: { label: 'Lists', hint: 'things to get', one: 'List' },
  park: { label: 'Parked, not for now', hint: '', one: 'Parked' },
};

export const ORDER = ['habit', 'chore', 'todo', 'event', 'list', 'park'];

// Where something can be done. Used to pick things that fit where you are right now.
export const WHERE = ['any', 'home', 'out', 'phone', 'computer'];

export const PLACE_OK = { work: ['phone', 'computer', 'any'], home: ['home', 'phone', 'computer', 'any'], out: ['out', 'phone', 'any'] };

// "Not now" answers, and the one-line help offered next time for the ones where the step itself doesn't change.
export const BLOCKS = [['big', 'Too big'], ['how', 'Not sure how'], ['energy', 'No energy'], ['dread', 'Dreading it'], ['boring', 'Boring'], ['time', 'Wrong time'], ['no', 'Not needed']];

// Kinds of help that are remembered, to learn which ones work.
export const WAY_IDS = ['findout', 'smaller', 'tiny', 'clock', 'music', 'place', 'look', 'prep'];

export const TALKY = /\b(call|ring|phone|email|e-mail|message|text|write to|reply)\b/i; // steps where a little script helps
