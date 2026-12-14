// "Help me say it".
import { find } from '../../storage/items.js';
import { scriptLines, scriptSheet } from '../sheets/script.js';
import { toast } from '../toast.js';

export const scriptActions = {
    script: el => { const t = find(el.dataset.id); if (t?.kind === 'todo') scriptSheet(t); },
    sccopy: () => navigator.clipboard?.writeText(scriptLines().join('\n')).then(() => toast('Copied.'), () => toast('Couldn’t copy. You can read it from here.')),
};
