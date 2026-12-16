// SQLite storage. One file in DATA_DIR; schema changes go in MIGRATIONS, in order.
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

const MIGRATIONS = [
  // 1: weekly template and the marks.
  `CREATE TABLE tasks (
     id       TEXT PRIMARY KEY,
     day      INTEGER NOT NULL CHECK (day BETWEEN 0 AND 6),        -- 0 = Monday
     who      TEXT NOT NULL CHECK (who IN ('ivan', 'thai', 'both')),
     kind     TEXT NOT NULL CHECK (kind IN ('duty', 'leisure')),
     title    TEXT NOT NULL,
     start_h  REAL NOT NULL,                                       -- 18.5 = 18:30
     end_h    REAL NOT NULL,
     CHECK (end_h > start_h)
   );
   CREATE TABLE completions (
     week     TEXT NOT NULL,                                       -- Monday, YYYY-MM-DD
     task_id  TEXT NOT NULL REFERENCES tasks(id),
     done_by  TEXT NOT NULL,
     done_at  TEXT NOT NULL,                                       -- ISO time, UTC
     PRIMARY KEY (week, task_id)
   );`,
];

export function openDb(file, seedFile) {
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');

  const version = db.prepare('PRAGMA user_version').get().user_version;
  for (let v = version; v < MIGRATIONS.length; v++) {
    tx(db, () => {
      db.exec(MIGRATIONS[v]);
      db.exec(`PRAGMA user_version = ${v + 1}`);
    });
  }

  if (seedFile && db.prepare('SELECT COUNT(*) AS n FROM tasks').get().n === 0) {
    const tasks = JSON.parse(readFileSync(seedFile, 'utf8'));
    const insert = db.prepare(
      'INSERT INTO tasks (id, day, who, kind, title, start_h, end_h) VALUES (?, ?, ?, ?, ?, ?, ?)',
    );
    tx(db, () => {
      for (const t of tasks) insert.run(t.id, t.day, t.who, t.kind, t.title, t.start, t.end);
    });
  }

  return makeStore(db);
}

function tx(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    fn();
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

function makeStore(db) {
  const q = {
    tasks: db.prepare(
      'SELECT id, day, who, kind, title, start_h AS start, end_h AS "end" FROM tasks ORDER BY day, start_h, who',
    ),
    task: db.prepare('SELECT id FROM tasks WHERE id = ?'),
    week: db.prepare('SELECT task_id, done_by, done_at FROM completions WHERE week = ?'),
    mark: db.prepare(
      `INSERT INTO completions (week, task_id, done_by, done_at) VALUES (?, ?, ?, ?)
       ON CONFLICT (week, task_id) DO NOTHING`,
    ),
    get: db.prepare('SELECT done_by, done_at FROM completions WHERE week = ? AND task_id = ?'),
    unmark: db.prepare('DELETE FROM completions WHERE week = ? AND task_id = ?'),
    ping: db.prepare('SELECT 1 AS ok'),
  };

  return {
    tasks: () => q.tasks.all(),
    hasTask: (id) => q.task.get(id) !== undefined,
    week(week) {
      const done = {};
      for (const r of q.week.all(week)) done[r.task_id] = { by: r.done_by, at: r.done_at };
      return done;
    },
    // Returns the mark as it now stands: { by, at } or null. Marking twice keeps the first mark.
    setDone(week, taskId, done, user, now = new Date()) {
      if (done) q.mark.run(week, taskId, user, now.toISOString());
      else q.unmark.run(week, taskId);
      const r = q.get.get(week, taskId);
      return r ? { by: r.done_by, at: r.done_at } : null;
    },
    ping: () => q.ping.get().ok === 1,
    close: () => db.close(),
  };
}
