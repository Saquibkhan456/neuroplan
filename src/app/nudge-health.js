// Can reminders actually reach the person?
import { NATIVE } from '../platform/env.js';
import { state } from '../storage/store.js';

// ---------- can nudges reach you? (Android app) ----------
// Any Android: notifications, exact timing, battery. A brand's own app-killer is an optional extra.
export let health = null; // { notifications, exact, battery, brand } from native.js

export const nudgeBlocked = () => !!(NATIVE && state.nudges && health && (!health.notifications || !health.exact));

export const BRANDS = { samsung: ['Samsung', 'In Battery, add NeuroPlan to “Never sleeping apps”.'], xiaomi: ['Xiaomi', 'Turn on Autostart for NeuroPlan.'],
  redmi: ['Xiaomi', 'Turn on Autostart for NeuroPlan.'], poco: ['Xiaomi', 'Turn on Autostart for NeuroPlan.'],
  huawei: ['Huawei', 'Switch NeuroPlan to “Manage manually” and allow all three.'], honor: ['Honor', 'Switch NeuroPlan to “Manage manually” and allow all three.'],
  oppo: ['Oppo', 'Allow NeuroPlan to auto-launch.'], realme: ['Realme', 'Allow NeuroPlan to auto-launch.'], oneplus: ['OnePlus', 'Allow NeuroPlan to auto-launch.'],
  vivo: ['Vivo', 'Allow NeuroPlan to run in the background.'] };

export const brandOf = () => Object.keys(BRANDS).find(b => (health?.brand || '').includes(b));

export const BRAND_OK = 'neuroplan.brandok';
export const setHealth = v => { health = v; };
