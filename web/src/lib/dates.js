// Week math in the browser's local time. Weeks start on Monday; day 0 = Monday.
export const DIAS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
export const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

export const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

export function addDays(d, n) {
  const t = new Date(d);
  t.setDate(t.getDate() + n);
  return t;
}

export const weekdayIndex = (d) => (d.getDay() + 6) % 7;

export const mondayOf = (d) => addDays(startOfDay(d), -weekdayIndex(d));

const pad = (n) => String(n).padStart(2, '0');
export const isoDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

// 18.5 -> "18h30", 7 -> "7h"
export function fmtHour(h) {
  const m = Math.round((h % 1) * 60);
  return `${Math.floor(h)}h${m ? pad(m) : ''}`;
}

export function rangeLabel(monday) {
  const sunday = addDays(monday, 6);
  return `${monday.getDate()} ${MES[monday.getMonth()]} – ${sunday.getDate()} ${MES[sunday.getMonth()]}`;
}
