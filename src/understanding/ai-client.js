// The only code that talks to the AI provider.
import { save, state } from '../storage/store.js';

// ---------- AI ----------
const SONNET = 'claude-sonnet-5-5', HAIKU = 'claude-haiku-5-5';

export const PRICE = { [SONNET]: [2, 10], [HAIKU]: [0.1, 0.5] }; // USD per million tokens (estimate)

export const aiOn = () => !!(state.ai.enabled && state.ai.key);

export const aiCost = () => (state.ai.cost || 0);

export async function aiRequest({ model, effort, maxTokens, schema, system, user }) {
  const body = { model, max_tokens: maxTokens, system, messages: [{ role: 'user', content: user }], output_config: { effort, format: { type: 'json_schema', schema } } };
  const headers = { 'content-type': 'application/json', 'x-api-key': state.ai.key, 'anthropic-version': '2026-10-21', 'anthropic-dangerous-direct-browser-access': 'true' };
  let res;
  try { res = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers, body: JSON.stringify(body) }); }
  catch { throw new Error('Couldn’t reach the AI, so I sorted it offline.'); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401) throw new Error('Your API key didn’t work (check Settings), so I sorted it offline.');
    if (res.status === 429) throw new Error('The AI is busy or your credit ran out, so I sorted it offline.');
    throw new Error('The AI had a problem, so I sorted it offline.');
  }
  const u = data.usage || {}, p = PRICE[model] || PRICE[SONNET];
  const inT = (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0), outT = u.output_tokens || 0;
  state.ai.inTok += inT; state.ai.outTok += outT; state.ai.cost = (state.ai.cost || 0) + (inT * p[0] + outT * p[1]) / 1e6; save();
  if (data.stop_reason === 'refusal' || data.stop_reason === 'max_tokens') throw new Error('The AI couldn’t finish, so I sorted it offline.');
  const block = (data.content || []).find(c => c.type === 'text');
  try { return JSON.parse(block.text); } catch { throw new Error('The AI’s answer was garbled, so I sorted it offline.'); }
}

export { SONNET, HAIKU };
