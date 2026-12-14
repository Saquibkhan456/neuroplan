// Help that changes the plan: a small step put in front of the one that is stuck.
import { TALKY } from '../domain/kinds.js';

const putBefore = (t, s, step) => { t.steps.splice(t.steps.indexOf(s), 0, { wait: 0, done: false, ...step }); t.skips = 0; };

export const addPrep = (t, s) => putBefore(t, s, { t: TALKY.test(s.t) ? 'Write down what you’ll say, in 3 short lines' : `Get things ready for: ${s.t}`, min: 3, where: s.where || 'any' });

export const addFindOut = (t, s) => putBefore(t, s, { t: `Find out how to: ${s.t}`.slice(0, 160), min: 5, where: 'any' });
