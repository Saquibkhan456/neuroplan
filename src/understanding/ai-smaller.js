// Constants for making a step smaller.

// "Not now" three times: ask the AI (Haiku) to make the step smaller.
export const SMALL_SCHEMA = { type: 'object', additionalProperties: false, required: ['steps'], properties: { steps: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['t', 'min'], properties: { t: { type: 'string' }, min: { type: 'integer' } } } } } };

export const LOOK = 'Just open or look at it: ';

export const TALKY = /\b(call|ring|phone|email|e-mail|message|text|write to|reply)\b/i; // steps where a little script helps
