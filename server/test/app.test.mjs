import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb, FIRST_WEEK } from '../db.mjs';
import { createApp, isMonday, makeToken, readToken, hashPassword, checkHash } from '../app.mjs';

const seed = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'seed-tasks.json');
const secret = 'x'.repeat(40);
const passwords = { ivan: 'senha-ivan', thai: 'senha-thai' };
const W = FIRST_WEEK; // 2026-12-14
const W2 = '2026-12-21';
let server, base, store;

async function start(s) {
  await new Promise((r) => s.listen(0, '127.0.0.1', r));
  return `http://127.0.0.1:${s.address().port}`;
}

before(async () => {
  const staticDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ns-static-'));
  fs.writeFileSync(path.join(staticDir, 'index.html'), '<!doctype html><title>app</title>');
  fs.writeFileSync(path.join(os.tmpdir(), 'ns-secret.txt'), 'secret');
  store = openDb(':memory:', seed);
  server = createApp({ store, passwords, secret, staticDir });
  base = await start(server);
});

after(async () => {
  await server.shutdown();
  store.close();
});

const json = (method, body, cookie) => ({
  method,
  headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
  body: body === undefined ? undefined : JSON.stringify(body),
});
const get = (url, cookie) => fetch(`${base}${url}`, { headers: { Cookie: cookie } }).then((r) => r.json());

async function login(user = 'ivan', password = passwords[user], b = base) {
  const r = await fetch(`${b}/api/login`, json('POST', { user, password }));
  assert.equal(r.status, 200);
  return r.headers.get('set-cookie').split(';')[0];
}

const newTask = { title: 'Mercado', who: 'both', kind: 'duty', day: 2, start: 10, end: 11 };

// ---------- units ----------

test('isMonday', () => {
  assert.equal(isMonday('2026-12-14'), true);
  assert.equal(isMonday('2026-12-15'), false);
  assert.equal(isMonday('2026-02-30'), false);
  assert.equal(isMonday('14/12/2026'), false);
});

test('tokens: valid, tampered, expired, other secret, alpha format', () => {
  const t = makeToken(secret, 'thai', 3);
  assert.deepEqual(readToken(secret, t), { user: 'thai', version: 3 });
  assert.equal(readToken(secret, t.replace('thai', 'ivan')), null);
  assert.equal(readToken(secret, t.replace('.3.', '.4.')), null);
  assert.equal(readToken('y'.repeat(40), t), null);
  assert.equal(readToken(secret, t, Date.now() + 400 * 86400 * 1000), null);
  assert.equal(readToken(secret, 'lixo'), null);
  // A cookie from the alpha (no version) still works as version 0.
  const value = `ivan.${Math.floor(Date.now() / 1000) + 1000}`;
  const old = `${value}.${crypto.createHmac('sha256', secret).update(value).digest('base64url')}`;
  assert.deepEqual(readToken(secret, old), { user: 'ivan', version: 0 });
});

test('password hashes', () => {
  const h = hashPassword('uma senha boa');
  assert.equal(checkHash('uma senha boa', h), true);
  assert.equal(checkHash('outra', h), false);
});

test('seed: 48 tasks, 10 of them work blocks', () => {
  const tasks = store.tasks(W);
  assert.equal(tasks.length, 48);
  assert.equal(tasks.filter((t) => t.kind === 'work').length, 10);
  assert.ok(tasks.every((t) => t.weekly));
  assert.equal(store.tasks('2026-12-07').length, 0, 'nothing before the first week');
});

test('migration from the alpha schema keeps marks and drops work marks', () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ns-mig-')), 'db.sqlite');
  // Build an alpha (version 1) database by hand.
  const { DatabaseSync } = process.getBuiltinModule('node:sqlite');
  const old = new DatabaseSync(file);
  old.exec(`CREATE TABLE tasks (id TEXT PRIMARY KEY, day INTEGER NOT NULL, who TEXT NOT NULL, kind TEXT NOT NULL,
              title TEXT NOT NULL, start_h REAL NOT NULL, end_h REAL NOT NULL);
            CREATE TABLE completions (week TEXT NOT NULL, task_id TEXT NOT NULL REFERENCES tasks(id),
              done_by TEXT NOT NULL, done_at TEXT NOT NULL, PRIMARY KEY (week, task_id));
            INSERT INTO tasks VALUES ('0-i-9', 0, 'ivan', 'duty', 'Trabalho', 9, 18), ('0-i-7', 0, 'ivan', 'leisure', 'Academia', 7, 8);
            INSERT INTO completions VALUES ('${W}', '0-i-9', 'ivan', '2026-12-14T12:00:00Z'), ('${W}', '0-i-7', 'ivan', '2026-12-14T12:00:00Z');
            PRAGMA user_version = 1;`);
  old.close();
  const s = openDb(file, seed);
  const tasks = s.tasks(W);
  assert.equal(tasks.length, 2, 'existing tasks kept, no re-seed');
  assert.equal(tasks.find((t) => t.id === '0-i-9').kind, 'work');
  assert.deepEqual(Object.keys(s.marks(W)), ['0-i-7']);
  s.close();
});

// ---------- HTTP ----------

test('health needs no login; API does', async () => {
  assert.equal((await fetch(`${base}/health`)).status, 200);
  assert.equal((await fetch(`${base}/api/weeks/${W}`)).status, 401);
  assert.equal((await (await fetch(`${base}/api/session`)).json()).user, null);
});

test('login: wrong password, unknown user, not JSON', async () => {
  assert.equal((await fetch(`${base}/api/login`, json('POST', { user: 'thai', password: 'nope' }))).status, 401);
  assert.equal((await fetch(`${base}/api/login`, json('POST', { user: 'bob', password: 'x' }))).status, 400);
  const form = await fetch(`${base}/api/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'user=ivan&password=senha-ivan',
  });
  assert.equal(form.status, 415);
});

test('login locks a user after 10 failures', async () => {
  const s = createApp({ store: openDb(':memory:', seed), passwords, secret });
  const b = await start(s);
  for (let i = 0; i < 10; i++) await fetch(`${b}/api/login`, json('POST', { user: 'ivan', password: 'x' }));
  const r = await fetch(`${b}/api/login`, json('POST', { user: 'ivan', password: passwords.ivan }));
  assert.equal(r.status, 429);
  await login('thai', passwords.thai, b);
  await s.shutdown();
});

test('week: tasks and marks together', async () => {
  const cookie = await login();
  const w = await get(`/api/weeks/${W}`, cookie);
  assert.equal(w.tasks.length, 48);
  assert.deepEqual(w.done, {});
});

test('mark and unmark a task; the mark records who', async () => {
  const cookie = await login('thai');
  const url = `${base}/api/weeks/${W}/tasks/0-t-21`;
  let r = await fetch(url, json('PUT', { done: true }, cookie));
  assert.equal((await r.json()).mark.by, 'thai');
  assert.equal((await get(`/api/weeks/${W}`, cookie)).done['0-t-21'].by, 'thai');
  assert.deepEqual((await get(`/api/weeks/${W2}`, cookie)).done, {});
  r = await fetch(url, json('PUT', { done: false }, cookie));
  assert.equal((await r.json()).mark, null);
});

test('marking twice keeps the first mark', async () => {
  const ivan = await login('ivan');
  const thai = await login('thai');
  const url = `${base}/api/weeks/${W}/tasks/6-k-10`;
  await fetch(url, json('PUT', { done: true }, ivan));
  assert.equal((await (await fetch(url, json('PUT', { done: true }, thai))).json()).mark.by, 'ivan');
  await fetch(url, json('PUT', { done: false }, ivan));
});

test('work blocks cannot be marked', async () => {
  const cookie = await login();
  const r = await fetch(`${base}/api/weeks/${W}/tasks/0-i-9`, json('PUT', { done: true }, cookie));
  assert.equal(r.status, 400);
});

test('bad week, unknown task, bad body', async () => {
  const cookie = await login();
  assert.equal((await fetch(`${base}/api/weeks/2026-12-15`, { headers: { Cookie: cookie } })).status, 400);
  assert.equal((await fetch(`${base}/api/weeks/${W}/tasks/nope`, json('PUT', { done: true }, cookie))).status, 404);
  assert.equal((await fetch(`${base}/api/weeks/${W}/tasks/0-i-7`, json('PUT', { done: 'yes' }, cookie))).status, 400);
});

test('task fields are checked', async () => {
  const cookie = await login();
  const bad = [
    { ...newTask, title: '  ' },
    { ...newTask, title: 'x'.repeat(61) },
    { ...newTask, who: 'bob' },
    { ...newTask, kind: 'x' },
    { ...newTask, day: 7 },
    { ...newTask, start: 5.5 },
    { ...newTask, end: 24.25 },
    { ...newTask, start: 10, end: 10 },
    { ...newTask, start: 10.1 },
  ];
  for (const b of bad) {
    const r = await fetch(`${base}/api/weeks/${W2}/tasks`, json('POST', b, cookie));
    assert.equal(r.status, 400, JSON.stringify(b));
  }
});

test('one-off task: only in its week, delete removes it', async () => {
  const cookie = await login();
  const r = await fetch(`${base}/api/weeks/${W2}/tasks`, json('POST', { ...newTask, weekly: false }, cookie));
  assert.equal(r.status, 201);
  const { task } = await r.json();
  assert.equal(task.weekly, false);
  assert.ok((await get(`/api/weeks/${W2}`, cookie)).tasks.some((t) => t.id === task.id));
  assert.ok(!(await get(`/api/weeks/2026-12-28`, cookie)).tasks.some((t) => t.id === task.id));
  const del = await fetch(`${base}/api/weeks/${W2}/tasks/${task.id}`, { method: 'DELETE', headers: { Cookie: cookie } });
  assert.equal(del.status, 204);
  assert.ok(!(await get(`/api/weeks/${W2}`, cookie)).tasks.some((t) => t.id === task.id));
});

test('priority: off by default, set on create and on edit', async () => {
  const cookie = await login();
  const add = (body) => fetch(`${base}/api/weeks/${W2}/tasks`, json('POST', body, cookie)).then((r) => r.json());
  const plain = (await add({ ...newTask, weekly: false })).task;
  assert.equal(plain.priority, false);
  const urgent = (await add({ ...newTask, weekly: false, priority: true })).task;
  assert.equal(urgent.priority, true);
  const r = await fetch(`${base}/api/weeks/${W2}/tasks/${plain.id}`, json('PATCH', { ...newTask, priority: true }, cookie));
  assert.equal((await r.json()).task.priority, true);
  const bad = await fetch(`${base}/api/weeks/${W2}/tasks`, json('POST', { ...newTask, priority: 'sim' }, cookie));
  assert.equal(bad.status, 400);
  assert.equal((await get(`/api/weeks/${W}`, cookie)).tasks[0].priority, false, 'seed tasks are not priority');
  for (const t of [plain, urgent]) await fetch(`${base}/api/weeks/${W2}/tasks/${t.id}`, { method: 'DELETE', headers: { Cookie: cookie } });
});

test('weekly task added in a week shows from that week on, not before', async () => {
  const cookie = await login();
  const { task } = await (await fetch(`${base}/api/weeks/${W2}/tasks`, json('POST', newTask, cookie))).json();
  assert.equal(task.weekly, true);
  assert.ok(!(await get(`/api/weeks/${W}`, cookie)).tasks.some((t) => t.id === task.id));
  assert.ok((await get(`/api/weeks/2027-03-01`, cookie)).tasks.some((t) => t.id === task.id));
  await fetch(`${base}/api/weeks/${W2}/tasks/${task.id}`, { method: 'DELETE', headers: { Cookie: cookie } });
});

test('editing a weekly task from a later week keeps past weeks and moves later marks', async () => {
  const cookie = await login();
  const mark = (week, on) => fetch(`${base}/api/weeks/${week}/tasks/0-i-7`, json('PUT', { done: on }, cookie));
  await mark(W, true);
  await mark(W2, true);

  const edit = { title: 'Corrida', who: 'ivan', kind: 'leisure', day: 0, start: 6.5, end: 7.5 };
  const r = await fetch(`${base}/api/weeks/${W2}/tasks/0-i-7`, json('PATCH', edit, cookie));
  assert.equal(r.status, 200);
  const { task } = await r.json();
  assert.notEqual(task.id, '0-i-7', 'split into a new task');
  assert.equal(task.title, 'Corrida');

  const before = await get(`/api/weeks/${W}`, cookie);
  assert.equal(before.tasks.find((t) => t.id === '0-i-7').title, 'Academia', 'past week unchanged');
  assert.ok(before.done['0-i-7'], 'past mark kept');

  const after = await get(`/api/weeks/${W2}`, cookie);
  assert.ok(!after.tasks.some((t) => t.id === '0-i-7'));
  assert.ok(after.done[task.id], 'mark moved to the new version');

  // Edit again in the same week: in place now.
  const again = await (await fetch(`${base}/api/weeks/${W2}/tasks/${task.id}`, json('PATCH', { ...edit, title: 'Corrida leve' }, cookie))).json();
  assert.equal(again.task.id, task.id);
});

test('deleting a weekly task ends it from that week; earlier weeks keep it', async () => {
  const cookie = await login();
  const del = await fetch(`${base}/api/weeks/${W2}/tasks/1-t-7`, { method: 'DELETE', headers: { Cookie: cookie } });
  assert.equal(del.status, 204);
  assert.ok((await get(`/api/weeks/${W}`, cookie)).tasks.some((t) => t.id === '1-t-7'));
  assert.ok(!(await get(`/api/weeks/${W2}`, cookie)).tasks.some((t) => t.id === '1-t-7'));
  assert.ok(!(await get(`/api/weeks/2027-01-04`, cookie)).tasks.some((t) => t.id === '1-t-7'));
});

test('password change: new password works, old does not, other sessions end', async () => {
  const s = createApp({ store: openDb(':memory:', seed), passwords, secret });
  const b = await start(s);
  const phone = await login('thai', passwords.thai, b);
  const laptop = await login('thai', passwords.thai, b);

  const wrong = await fetch(`${b}/api/password`, json('POST', { current: 'nope', next: 'nova-senha-1' }, laptop));
  assert.equal(wrong.status, 400);
  const short = await fetch(`${b}/api/password`, json('POST', { current: passwords.thai, next: 'curta' }, laptop));
  assert.equal(short.status, 400);

  const r = await fetch(`${b}/api/password`, json('POST', { current: passwords.thai, next: 'nova-senha-1' }, laptop));
  assert.equal(r.status, 200);
  const laptopNew = r.headers.get('set-cookie').split(';')[0];

  const session = (c) => fetch(`${b}/api/session`, { headers: { Cookie: c } }).then((x) => x.json());
  assert.equal((await session(phone)).user, null, 'other device logged out');
  assert.equal((await session(laptopNew)).user, 'thai', 'this device stays in');

  assert.equal((await fetch(`${b}/api/login`, json('POST', { user: 'thai', password: passwords.thai }))).status, 401);
  await login('thai', 'nova-senha-1', b);
  await login('ivan', passwords.ivan, b); // the other person is untouched
  await s.shutdown();
});

test('stats: totals leave out work; early, on the day and late by calendar day', () => {
  const s = openDb(':memory:', seed);
  // Monday tasks of the seed week: Ivan 0-i-7 (Mon), Thai 1-t-7 (Tue), joint 5-k-10 (Sat).
  s.setDone(W, '0-i-7', true, 'ivan', new Date('2026-12-14T15:00:00Z')); // Monday: on the day
  s.setDone(W, '1-t-7', true, 'thai', new Date('2026-12-14T15:00:00Z')); // Tue task done Monday: early
  s.setDone(W, '5-k-10', true, 'ivan', new Date('2026-12-21T15:00:00Z')); // Sat task done next Monday: 2 days late
  const [prev, w] = s.stats(W, 2);
  assert.equal(prev.week, '2026-12-07');
  assert.equal(prev.total, 0);
  assert.equal(w.total, 38);
  assert.equal(w.done, 3);
  assert.deepEqual([w.early, w.onDay, w.late, w.lateDays], [1, 1, 1, 2]);
  assert.deepEqual(w.people.ivan, { total: 14, done: 1 });
  assert.equal(w.people.both.done, 1);
  s.close();
});

test('stats API checks its input', async () => {
  const cookie = await login();
  assert.equal((await fetch(`${base}/api/stats?to=2026-12-15`, { headers: { Cookie: cookie } })).status, 400);
  assert.equal((await fetch(`${base}/api/stats?to=${W}&weeks=99`, { headers: { Cookie: cookie } })).status, 400);
  const r = await get(`/api/stats?to=${W2}&weeks=2`, cookie);
  assert.equal(r.weeks.length, 2);
});

test('a change reaches the other person through the event stream', async () => {
  const ivan = await login('ivan');
  const thai = await login('thai');
  const ctrl = new AbortController();
  const stream = await fetch(`${base}/api/stream`, { headers: { Cookie: thai }, signal: ctrl.signal });
  const reader = stream.body.getReader();
  await fetch(`${base}/api/weeks/${W}/tasks/2-i-7`, json('PUT', { done: true }, ivan));
  await fetch(`${base}/api/weeks/${W2}/tasks`, json('POST', { ...newTask, weekly: false }, ivan));
  let text = '';
  while (!text.includes('"type":"tasks"')) text += new TextDecoder().decode((await reader.read()).value);
  const events = text.split('\n').filter((l) => l.startsWith('data: ')).map((l) => JSON.parse(l.slice(6)));
  assert.equal(events[0].type, 'mark');
  assert.equal(events[0].mark.by, 'ivan');
  assert.deepEqual(events[1], { type: 'tasks', week: W2, by: 'ivan' });
  ctrl.abort();
});

test('static: app fallback, no path escape, missing asset is 404', async () => {
  const page = await fetch(`${base}/qualquer/coisa`);
  assert.match(await page.text(), /<title>app/);
  assert.equal((await fetch(`${base}/assets/nope.js`)).status, 404);
  const escape = await fetch(`${base}/..%2f..%2fns-secret.txt`);
  assert.notEqual(await escape.text(), 'secret');
});

// ---------- only this week vs this week and later ----------

test('editing only one week of a weekly task: other weeks and their marks unchanged', () => {
  const s = openDb(':memory:', seed);
  const W3 = '2026-12-28';
  const W4 = '2027-01-04';
  for (const w of [W, W2, W3]) s.setDone(w, '0-i-7', true, 'ivan');
  const t = s.addTask(newTask, W, true);
  s.setDone(W2, t.id, true, 'thai');

  // Middle week: before keeps the id, this week is a one-off, later weeks a copy with their marks.
  const one = s.editTask('0-i-7', { title: 'Corrida', who: 'ivan', kind: 'leisure', day: 0, start: 6.5, end: 7.5 }, W2, 'week');
  assert.equal(one.weekly, false);
  assert.equal(one.title, 'Corrida');
  assert.ok(s.marks(W2)[one.id], 'mark of the week moved to the one-off');
  assert.ok(s.tasks(W).some((x) => x.id === '0-i-7' && x.title === 'Academia'));
  assert.ok(s.marks(W)['0-i-7']);
  const later = s.tasks(W3).find((x) => x.day === 0 && x.who === 'ivan' && x.start === 7);
  assert.equal(later.title, 'Academia');
  assert.equal(later.weekly, true);
  assert.ok(s.marks(W3)[later.id], 'later mark follows the copy');
  assert.ok(s.tasks(W4).some((x) => x.id === later.id), 'and the copy goes on');
  assert.equal(s.tasks(W2).filter((x) => x.title === 'Academia' && x.day === 0).length, 0);

  // First week of a task: it just starts a week later.
  const first = s.editTask(t.id, { ...newTask, title: 'Feira' }, W, 'week');
  assert.ok(s.tasks(W2).some((x) => x.id === t.id && x.title === 'Mercado'));
  assert.ok(s.marks(W2)[t.id], 'its mark stays');
  assert.ok(!s.tasks(W).some((x) => x.id === t.id));
  assert.equal(first.title, 'Feira');

  // A one-off is changed in place whatever the scope.
  assert.equal(s.editTask(first.id, { ...newTask, title: 'Feira livre' }, W, 'week').id, first.id);
  s.close();
});

test('deleting only one week of a weekly task', () => {
  const s = openDb(':memory:', seed);
  const W3 = '2026-12-28';
  s.setDone(W2, '0-i-7', true, 'ivan');
  s.setDone(W3, '0-i-7', true, 'ivan');
  s.deleteTask('0-i-7', W2, 'week');
  assert.ok(s.tasks(W).some((x) => x.id === '0-i-7'));
  assert.ok(!s.tasks(W2).some((x) => x.title === 'Academia' && x.day === 0));
  assert.deepEqual(Object.keys(s.marks(W2)), []);
  const later = s.tasks(W3).find((x) => x.title === 'Academia' && x.day === 0);
  assert.ok(later && s.marks(W3)[later.id]);

  // A task that only had one week left is gone entirely.
  const t = s.addTask(newTask, W, true);
  s.deleteTask(t.id, W, 'onward'); // hard delete, it starts this week
  const u = s.addTask(newTask, W, true);
  s.deleteTask(u.id, W2); // now shows only in W
  s.setDone(W, u.id, true, 'ivan');
  s.deleteTask(u.id, W, 'week');
  assert.ok(!s.tasks(W).some((x) => x.id === u.id));
  assert.deepEqual(s.marks(W)[u.id], undefined);
  s.close();
});

test('HTTP: scope on PATCH and DELETE, bad scope rejected', async () => {
  const cookie = await login();
  const W5 = '2027-01-11';
  const created = (await (await fetch(`${base}/api/weeks/${W5}/tasks`, json('POST', newTask, cookie))).json()).task;
  const bad = await fetch(`${base}/api/weeks/${W5}/tasks/${created.id}`, json('PATCH', { ...newTask, scope: 'all' }, cookie));
  assert.equal(bad.status, 400);
  const r = await fetch(`${base}/api/weeks/${W5}/tasks/${created.id}`, json('PATCH', { ...newTask, title: 'Só hoje', scope: 'week' }, cookie));
  assert.equal(r.status, 200);
  assert.equal((await r.json()).task.weekly, false);
  const next = await get(`/api/weeks/2027-01-18`, cookie);
  assert.ok(next.tasks.some((x) => x.id === created.id && x.title === 'Mercado'));
  const del = await fetch(`${base}/api/weeks/2027-01-18/tasks/${created.id}?scope=week`, { method: 'DELETE', headers: { Cookie: cookie } });
  assert.equal(del.status, 204);
  assert.ok(!(await get(`/api/weeks/2027-01-18`, cookie)).tasks.some((x) => x.title === 'Mercado' && x.day === 2));
  assert.ok((await get(`/api/weeks/2027-01-25`, cookie)).tasks.some((x) => x.title === 'Mercado' && x.day === 2));
});

test('an emptied database is not seeded again', () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ns-empty-')), 'db.sqlite');
  const s = openDb(file, seed);
  assert.equal(s.tasks(W).length, 48);
  s.close();
  const { DatabaseSync } = process.getBuiltinModule('node:sqlite');
  const raw = new DatabaseSync(file);
  raw.exec('DELETE FROM completions; DELETE FROM tasks;');
  raw.close();
  const again = openDb(file, seed);
  assert.equal(again.tasks(W).length, 0);
  again.close();
});
