// Which kind of help has actually got this person moving. Reads the history; changes nothing.
const HELP_WINDOW = 48 * 3600e3; // moving within two days counts for the help tried

// { way: times }: each start or finish credits only the last help tried on that task.
export function helped(events) {
  const open = new Map(), wins = {};
  for (const e of events || []) {
    if (e.type === 'tried') open.set(e.taskId, e);
    else if (e.type === 'done' || e.type === 'started') {
      const t = open.get(e.taskId);
      if (t && e.at - t.at <= HELP_WINDOW) wins[t.way] = (wins[t.way] || 0) + 1;
      open.delete(e.taskId);
    }
  }
  return wins;
}
