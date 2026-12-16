// Horizontal place of each task in a day column, as fractions of the column width.
//
// Normally Ivan uses the left half, Thai the right half and joint tasks the whole width,
// as in the design. When tasks that need the same half overlap in time, that group of
// tasks is laid out side by side in equal columns instead (Ivan first, then joint, then Thai).
const HALVES = { ivan: ['L'], thai: ['R'], both: ['L', 'R'] };
const DEFAULT = {
  ivan: { left: 0, width: 0.5 },
  thai: { left: 0.5, width: 0.5 },
  both: { left: 0, width: 1 },
};
const ORDER = { ivan: 0, both: 1, thai: 2 };

const overlaps = (a, b) => a.start < b.end && b.start < a.end;
const clash = (a, b) => overlaps(a, b) && HALVES[a.who].some((h) => HALVES[b.who].includes(h));

// Groups of tasks linked by overlapping in time.
function groups(tasks) {
  const sorted = [...tasks].sort((a, b) => a.start - b.start || a.end - b.end);
  const out = [];
  let group = [];
  let end = -Infinity;
  for (const t of sorted) {
    if (group.length && t.start >= end) {
      out.push(group);
      group = [];
      end = -Infinity;
    }
    group.push(t);
    end = Math.max(end, t.end);
  }
  if (group.length) out.push(group);
  return out;
}

// Side by side in `span` of the width starting at `offset`; returns id -> place.
function columns(items, offset, span, out) {
  const cols = [];
  const col = new Map();
  for (const t of items) {
    let k = cols.findIndex((list) => list.every((o) => !overlaps(o, t)));
    if (k === -1) {
      k = cols.length;
      cols.push([]);
    }
    cols[k].push(t);
    col.set(t.id, k);
  }
  for (const t of items) out.set(t.id, { left: offset + (col.get(t.id) * span) / cols.length, width: span / cols.length });
}

/**
 * Normally Ivan uses the left half, Thai the right half and joint tasks the whole width,
 * as in the design. When one person's tasks overlap, only that person's half is split.
 * When a joint task overlaps a personal one, that group shares the whole width in equal
 * columns (Ivan first, then joint, then Thai).
 */
export function layoutDay(tasks) {
  const out = new Map();
  for (const g of groups(tasks)) {
    if (!g.some((a, i) => g.some((b, j) => j > i && clash(a, b)))) {
      for (const t of g) out.set(t.id, DEFAULT[t.who]);
      continue;
    }
    if (g.some((t) => t.who === 'both')) {
      const items = [...g].sort((a, b) => ORDER[a.who] - ORDER[b.who] || a.start - b.start || a.end - b.end);
      columns(items, 0, 1, out);
      continue;
    }
    for (const [who, offset] of [['ivan', 0], ['thai', 0.5]]) {
      for (const sub of groups(g.filter((t) => t.who === who))) columns(sub, offset, 0.5, out);
    }
  }
  return out;
}
