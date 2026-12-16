// SQLite storage. One file in DATA_DIR; schema changes go in MIGRATIONS, in order.
//
// Tasks come in two sorts:
// - weekly: shown every week from `from_week` up to, not including, `until_week` (NULL = no end);
// - one-off: shown only in `week`.
// Weeks are named by their Monday, YYYY-MM-DD. Adding, editing or deleting a weekly task
// takes effect from the week where it is done, so past weeks (and their stats) stay as they were.
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import crypto from 'node:crypto';

export const FIRST_WEEK = '2026-12-14'; // the week the app started; seed tasks begin here
export const DAY_START = 6;
export const DAY_END = 24;

const MIGRATIONS = [
  // 1: weekly template and the marks.
  `CREATE TABLE tasks (
     id       TEXT PRIMARY KEY,
     day      INTEGER NOT NULL CHECK (day BETWEEN 0 AND 6),
     who      TEXT NOT NULL CHECK (who IN ('ivan', 'thai', 'both')),
     kind     TEXT NOT NULL CHECK (kind IN ('duty', 'leisure')),
     title    TEXT NOT NULL,
     start_h  REAL NOT NULL,
     end_h    REAL NOT NULL,
     CHECK (end_h > start_h)
   );
   CREATE TABLE completions (
     week     TEXT NOT NULL,
     task_id  TEXT NOT NULL REFERENCES tasks(id),
     done_by  TEXT NOT NULL,
     done_at  TEXT NOT NULL,
     PRIMARY KEY (week, task_id)
   );`,

  // 2: weekly vs one-off tasks, "work" blocks (not tickable), passwords set in the app.
  `CREATE TABLE tasks_new (
     id          TEXT PRIMARY KEY,
     day         INTEGER NOT NULL CHECK (day BETWEEN 0 AND 6),        -- 0 = Monday
     who         TEXT NOT NULL CHECK (who IN ('ivan', 'thai', 'both')),
     kind        TEXT NOT NULL CHECK (kind IN ('duty', 'leisure', 'work')),
     title       TEXT NOT NULL,
     start_h     REAL NOT NULL,                                       -- 18.5 = 18:30
     end_h       REAL NOT NULL,
     from_week   TEXT,
     until_week  TEXT,
     week        TEXT,
     CHECK (end_h > start_h AND start_h >= ${DAY_START} AND end_h <= ${DAY_END}),
     CHECK ((week IS NULL) = (from_week IS NOT NULL))
   );
   INSERT INTO tasks_new (id, day, who, kind, title, start_h, end_h, from_week)
     SELECT id, day, who, CASE WHEN title = 'Trabalho' THEN 'work' ELSE kind END,
            title, start_h, end_h, '${FIRST_WEEK}'
     FROM tasks;
   DELETE FROM completions WHERE task_id IN (SELECT id FROM tasks WHERE title = 'Trabalho');
   DROP TABLE tasks;
   ALTER TABLE tasks_new RENAME TO tasks;
   CREATE INDEX tasks_week ON tasks (week);
   CREATE TABLE users (
     name        TEXT PRIMARY KEY CHECK (name IN ('ivan', 'thai')),
     pass_hash   TEXT,                       -- NULL: use the password from .env
     version     INTEGER NOT NULL DEFAULT 0, -- goes up on each change; older sessions end
     changed_at  TEXT
   );`,

  // 3: high-priority flag on tasks.
  `ALTER TABLE tasks ADD COLUMN priority INTEGER NOT NULL DEFAULT 0 CHECK (priority IN (0, 1));`,
];

export function openDb(file, seedFile) {
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');

  // Table rebuilds need foreign keys off while they run.
  db.exec('PRAGMA foreign_keys = OFF');
  const version = db.prepare('PRAGMA user_version').get().user_version;
  for (let v = version; v < MIGRATIONS.length; v++) {
    tx(db, () => {
      db.exec(MIGRATIONS[v]);
      db.exec(`PRAGMA user_version = ${v + 1}`);
    });
  }
  const broken = db.prepare('PRAGMA foreign_key_check').all();
  if (broken.length) throw new Error(`Foreign key check failed: ${JSON.stringify(broken)}`);
  db.exec('PRAGMA foreign_keys = ON');

  // Seed only a brand-new database: an emptied one (the people cleared it) stays empty.
  if (seedFile && version === 0 && db.prepare('SELECT COUNT(*) AS n FROM tasks').get().n === 0) {
    const tasks = JSON.parse(readFileSync(seedFile, 'utf8'));
    const insert = db.prepare(
      'INSERT INTO tasks (id, day, who, kind, title, start_h, end_h, from_week) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    );
    tx(db, () => {
      for (const t of tasks) insert.run(t.id, t.day, t.who, t.kind, t.title, t.start, t.end, FIRST_WEEK);
    });
  }

  return makeStore(db);
}

function tx(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const out = fn();
    db.exec('COMMIT');
    return out;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

const dbFields = (f) => ({ ...f, priority: f.priority ? 1 : 0 });

const newId = () => `t-${crypto.randomBytes(6).toString('base64url')}`;

const COLS = `id, day, who, kind, title, start_h AS start, end_h AS "end", priority,
              CASE WHEN week IS NULL THEN 1 ELSE 0 END AS weekly`;
const IN_WEEK = `(week = :w OR (week IS NULL AND from_week <= :w AND (until_week IS NULL OR :w < until_week)))`;

function row(t) {
  return t && { ...t, weekly: t.weekly === 1, priority: t.priority === 1 };
}

function addDays(iso, n) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// Local calendar date (server TZ) of an ISO timestamp.
function localDate(iso) {
  const d = new Date(iso);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function makeStore(db) {
  const q = {
    week: db.prepare(`SELECT ${COLS} FROM tasks WHERE ${IN_WEEK} ORDER BY day, start_h, who`),
    taskInWeek: db.prepare(`SELECT ${COLS} FROM tasks WHERE id = :id AND ${IN_WEEK}`),
    task: db.prepare('SELECT * FROM tasks WHERE id = ?'),
    marks: db.prepare('SELECT task_id, done_by, done_at FROM completions WHERE week = ?'),
    mark: db.prepare(
      `INSERT INTO completions (week, task_id, done_by, done_at) VALUES (?, ?, ?, ?)
       ON CONFLICT (week, task_id) DO NOTHING`,
    ),
    getMark: db.prepare('SELECT done_by, done_at FROM completions WHERE week = ? AND task_id = ?'),
    unmark: db.prepare('DELETE FROM completions WHERE week = ? AND task_id = ?'),
    insert: db.prepare(
      `INSERT INTO tasks (id, day, who, kind, title, start_h, end_h, priority, from_week, until_week, week)
       VALUES (:id, :day, :who, :kind, :title, :start, :end, :priority, :from_week, :until_week, :week)`,
    ),
    update: db.prepare(
      `UPDATE tasks SET day = :day, who = :who, kind = :kind, title = :title, start_h = :start, end_h = :end,
              priority = :priority
       WHERE id = :id`,
    ),
    endAt: db.prepare('UPDATE tasks SET until_week = ? WHERE id = ?'),
    startAt: db.prepare('UPDATE tasks SET from_week = ? WHERE id = ?'),
    moveMark: db.prepare('UPDATE completions SET task_id = ? WHERE task_id = ? AND week = ?'),
    remove: db.prepare('DELETE FROM tasks WHERE id = ?'),
    removeMarks: db.prepare('DELETE FROM completions WHERE task_id = ?'),
    removeMarksFrom: db.prepare('DELETE FROM completions WHERE task_id = ? AND week >= ?'),
    moveMarksFrom: db.prepare('UPDATE completions SET task_id = ? WHERE task_id = ? AND week >= ?'),
    user: db.prepare('SELECT pass_hash, version FROM users WHERE name = ?'),
    setPass: db.prepare(
      `INSERT INTO users (name, pass_hash, version, changed_at) VALUES (:name, :hash, 1, :at)
       ON CONFLICT (name) DO UPDATE SET pass_hash = :hash, version = version + 1, changed_at = :at`,
    ),
    ping: db.prepare('SELECT 1 AS ok'),
  };

  // Take one week out of a weekly task that shows in it, keeping the weeks before and after.
  // The weeks after go on as a copy (new id) that takes their marks; this week's mark stays
  // on `t.id` for the caller to move or drop.
  function carveWeek(t, week) {
    const after = addDays(week, 7);
    const tail = t.until_week === null || t.until_week > after;
    if (t.from_week >= week) {
      // Starts this week: it simply starts a week later (or, with nothing left, the caller drops it).
      if (tail) q.startAt.run(after, t.id);
      return { keep: tail };
    }
    q.endAt.run(week, t.id);
    if (tail) {
      const copy = newId();
      q.insert.run({
        id: copy, day: t.day, who: t.who, kind: t.kind, title: t.title, start: t.start_h, end: t.end_h,
        priority: t.priority, from_week: after, until_week: t.until_week, week: null,
      });
      q.moveMarksFrom.run(copy, t.id, after);
    }
    return { keep: true };
  }

  const store = {
    // Tasks shown in a week, each with weekly: true/false.
    tasks: (week) => q.week.all({ w: week }).map(row),
    taskInWeek: (id, week) => row(q.taskInWeek.get({ id, w: week })),

    marks(week) {
      const done = {};
      for (const r of q.marks.all(week)) done[r.task_id] = { by: r.done_by, at: r.done_at };
      return done;
    },

    // Returns the mark as it now stands: { by, at } or null. Marking twice keeps the first mark.
    setDone(week, taskId, done, user, now = new Date()) {
      if (done) q.mark.run(week, taskId, user, now.toISOString());
      else q.unmark.run(week, taskId);
      const r = q.getMark.get(week, taskId);
      return r ? { by: r.done_by, at: r.done_at } : null;
    },

    // fields: { title, who, kind, day, start, end, priority } (priority stored as 0/1). weekly: from `week` on; else only in `week`.
    addTask(input, week, weekly) {
      const fields = dbFields(input);
      const id = newId();
      q.insert.run({
        id,
        ...fields,
        from_week: weekly ? week : null,
        until_week: null,
        week: weekly ? null : week,
      });
      return store.taskInWeek(id, week);
    },

    // Change a task as seen in `week`.
    // scope 'onward' (default): a weekly task that started before `week` is split: the old
    //   version ends before `week`, a new one starts there and takes over the marks from `week` on.
    // scope 'week': a weekly task loses this one week, and a one-off task with the new fields
    //   (and this week's mark) takes its place; other weeks stay as they were.
    // Returns the task as it now is in `week`.
    editTask(id, input, week, scope = 'onward') {
      const fields = dbFields(input);
      return tx(db, () => {
        const t = q.task.get(id);
        if (t.week === null && scope === 'week') {
          const one = newId();
          q.insert.run({ id: one, ...fields, from_week: null, until_week: null, week });
          q.moveMark.run(one, id, week);
          if (!carveWeek(t, week).keep) q.remove.run(id);
          return store.taskInWeek(one, week);
        }
        // One-off, or a weekly task that starts this week: change it in place.
        if (t.week !== null || t.from_week >= week) {
          q.update.run({ id, ...fields });
          return store.taskInWeek(id, week);
        }
        const next = newId();
        q.endAt.run(week, id);
        q.insert.run({ id: next, ...fields, from_week: week, until_week: t.until_week, week: null });
        q.moveMarksFrom.run(next, id, week);
        return store.taskInWeek(next, week);
      });
    },

    // Delete a task as seen in `week`: a one-off goes. A weekly task stops showing from `week` on
    // (scope 'onward', default) or only in `week` (scope 'week').
    deleteTask(id, week, scope = 'onward') {
      tx(db, () => {
        const t = q.task.get(id);
        if (t.week === null && scope === 'week') {
          q.unmark.run(week, id);
          if (!carveWeek(t, week).keep) {
            q.removeMarks.run(id);
            q.remove.run(id);
          }
          return;
        }
        if (t.week !== null || t.from_week >= week) {
          q.removeMarks.run(id);
          q.remove.run(id);
        } else {
          q.endAt.run(week, id);
          q.removeMarksFrom.run(id, week);
        }
      });
    },

    // { hash, version } or null when the user never set a password in the app.
    password(user) {
      const r = q.user.get(user);
      return { hash: r?.pass_hash ?? null, version: r?.version ?? 0 };
    },
    setPassword(user, hash, now = new Date()) {
      q.setPass.run({ name: user, hash, at: now.toISOString() });
      return store.password(user).version;
    },

    // Per week, oldest first, for the `count` weeks ending with `lastWeek`. Work blocks are
    // left out. A done task is "early" / "on the day" / "late" by the calendar day it was
    // marked on (server TZ) against the day it was scheduled for.
    stats(lastWeek, count) {
      const out = [];
      for (let i = count - 1; i >= 0; i--) {
        const week = addDays(lastWeek, -7 * i);
        const marks = store.marks(week);
        const people = {
          ivan: { total: 0, done: 0 },
          thai: { total: 0, done: 0 },
          both: { total: 0, done: 0 },
        };
        const w = { week, total: 0, done: 0, early: 0, onDay: 0, late: 0, lateDays: 0, people };
        for (const t of store.tasks(week)) {
          if (t.kind === 'work') continue;
          w.total++;
          people[t.who].total++;
          const m = marks[t.id];
          if (!m) continue;
          w.done++;
          people[t.who].done++;
          const due = addDays(week, t.day);
          const got = localDate(m.at);
          if (got < due) w.early++;
          else if (got > due) {
            w.late++;
            w.lateDays += Math.round((Date.parse(`${got}T00:00:00Z`) - Date.parse(`${due}T00:00:00Z`)) / 86400000);
          } else w.onDay++;
        }
        out.push(w);
      }
      return out;
    },

    ping: () => q.ping.get().ok === 1,
    close: () => db.close(),
  };
  return store;
}
