// Task rules shared by the views. Times are local to the browser.
import { addDays } from './dates.js';

// Work blocks are shown on the grid only; they never count and are never late.
export const countable = (t) => t.kind !== 'work';

export const byDayTime = (a, b) =>
  a.day - b.day || a.start - b.start || a.end - b.end || a.title.localeCompare(b.title, 'pt-BR');

// When a task of the week starting `monday` ends (24 = midnight, the next day).
export function endsAt(monday, task) {
  const d = addDays(monday, task.day);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), Math.floor(task.end), Math.round((task.end % 1) * 60));
}

// Late: not done, and its end time has passed.
export const isLate = (task, monday, done, now) =>
  countable(task) && !done?.[task.id] && endsAt(monday, task) <= now;

/**
 * What needs attention in a week: late tasks, and high-priority tasks still to do
 * (a late priority task is listed once, under late). Each list sorted by day and time.
 */
export function attention(tasks, monday, done, now) {
  if (!done) return { late: [], priority: [] };
  const open = tasks.filter((t) => countable(t) && !done[t.id]);
  const late = open.filter((t) => endsAt(monday, t) <= now).sort(byDayTime);
  const lateIds = new Set(late.map((t) => t.id));
  const priority = open.filter((t) => t.priority && !lateIds.has(t.id)).sort(byDayTime);
  return { late, priority };
}
