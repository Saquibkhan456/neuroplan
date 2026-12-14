// Every tap action (data-a="…"), put together.
import { captureActions } from './capture.js';
import { dataActions } from './data.js';
import { estimatesActions } from './estimates.js';
import { focusActions } from './focus.js';
import { itemsActions } from './items.js';
import { navigationActions } from './navigation.js';
import { postponeActions } from './postpone.js';
import { quickActions } from './quick.js';
import { recoveryActions } from './recovery.js';
import { remindersActions } from './reminders.js';
import { scriptActions } from './script.js';

export const A = {
  ...navigationActions,
  ...estimatesActions,
  ...captureActions,
  ...focusActions,
  ...quickActions,
  ...postponeActions,
  ...recoveryActions,
  ...itemsActions,
  ...remindersActions,
  ...scriptActions,
  ...dataActions,
};
