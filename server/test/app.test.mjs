import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb } from '../db.mjs';
import { createApp, isMonday, makeToken, readToken } from '../app.mjs';

const seed = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'seed-tasks.json');
const secret = 'x'.repeat(40);
const passwords = { ivan: 'senha-ivan', thai: 'senha-thai' };
let server, base, store, staticDir;

before(async () => {
  staticDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ns-static-'));
  fs.writeFileSync(path.join(staticDir, 'index.html'), '<!doctype html><title>app</title>');
  fs.writeFileSync(path.join(os.tmpdir(), 'ns-secret.txt'), 'secret');
  store = openDb(':memory:', seed);
  server = createApp({ store, passwords, secret, staticDir });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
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

async function login(user = 'ivan') {
  const r = await fetch(`${base}/api/login`, json('POST', { user, password: passwords[user] }));
  assert.equal(r.status, 200);
  return r.headers.get('set-cookie').split(';')[0];
}

test('isMonday', () => {
  assert.equal(isMonday('2026-12-14'), true);
  assert.equal(isMonday('2026-12-15'), false);
  assert.equal(isMonday('2026-02-30'), false);
  assert.equal(isMonday('14/12/2026'), false);
});

test('tokens: valid, tampered, expired, other secret', () => {
  const t = makeToken(secret, 'thai');
  assert.equal(readToken(secret, t), 'thai');
  assert.equal(readToken(secret, t.replace('thai', 'ivan')), null);
  assert.equal(readToken('y'.repeat(40), t), null);
  assert.equal(readToken(secret, t, Date.now() + 400 * 86400 * 1000), null);
  assert.equal(readToken(secret, 'lixo'), null);
});

test('seed loads the 48 tasks of the design once', () => {
  assert.equal(store.tasks().length, 48);
});

test('health needs no login', async () => {
  assert.equal((await fetch(`${base}/health`)).status, 200);
});

test('API needs a session', async () => {
  assert.equal((await fetch(`${base}/api/tasks`)).status, 401);
  const s = await (await fetch(`${base}/api/session`)).json();
  assert.equal(s.user, null);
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
  const s = createApp({ store, passwords, secret });
  await new Promise((r) => s.listen(0, '127.0.0.1', r));
  const b = `http://127.0.0.1:${s.address().port}`;
  for (let i = 0; i < 10; i++) await fetch(`${b}/api/login`, json('POST', { user: 'ivan', password: 'x' }));
  const r = await fetch(`${b}/api/login`, json('POST', { user: 'ivan', password: passwords.ivan }));
  assert.equal(r.status, 429);
  const other = await fetch(`${b}/api/login`, json('POST', { user: 'thai', password: passwords.thai }));
  assert.equal(other.status, 200);
  await s.shutdown();
});

test('mark and unmark a task; the mark records who', async () => {
  const cookie = await login('thai');
  const url = `${base}/api/weeks/2026-12-14/tasks/0-t-8`;

  let r = await fetch(url, json('PUT', { done: true }, cookie));
  assert.equal(r.status, 200);
  assert.equal((await r.json()).mark.by, 'thai');

  let w = await (await fetch(`${base}/api/weeks/2026-12-14`, { headers: { Cookie: cookie } })).json();
  assert.equal(w.done['0-t-8'].by, 'thai');

  // Another week is separate.
  w = await (await fetch(`${base}/api/weeks/2026-12-21`, { headers: { Cookie: cookie } })).json();
  assert.deepEqual(w.done, {});

  r = await fetch(url, json('PUT', { done: false }, cookie));
  assert.equal((await r.json()).mark, null);
});

test('marking twice keeps the first mark', async () => {
  const ivan = await login('ivan');
  const thai = await login('thai');
  const url = `${base}/api/weeks/2026-12-14/tasks/6-k-10`;
  await fetch(url, json('PUT', { done: true }, ivan));
  const r = await (await fetch(url, json('PUT', { done: true }, thai))).json();
  assert.equal(r.mark.by, 'ivan');
});

test('bad week, unknown task, bad body', async () => {
  const cookie = await login();
  assert.equal((await fetch(`${base}/api/weeks/2026-12-15`, { headers: { Cookie: cookie } })).status, 400);
  assert.equal((await fetch(`${base}/api/weeks/2026-12-14/tasks/nope`, json('PUT', { done: true }, cookie))).status, 404);
  assert.equal((await fetch(`${base}/api/weeks/2026-12-14/tasks/0-i-9`, json('PUT', { done: 'yes' }, cookie))).status, 400);
});

test('a change reaches the other person through the event stream', async () => {
  const ivan = await login('ivan');
  const thai = await login('thai');
  const ctrl = new AbortController();
  const stream = await fetch(`${base}/api/stream`, { headers: { Cookie: thai }, signal: ctrl.signal });
  assert.equal(stream.status, 200);
  const reader = stream.body.getReader();

  await fetch(`${base}/api/weeks/2026-12-14/tasks/2-i-7`, json('PUT', { done: true }, ivan));

  let text = '';
  while (!text.includes('"type":"mark"')) text += new TextDecoder().decode((await reader.read()).value);
  const event = JSON.parse(text.split('\n').find((l) => l.startsWith('data: ')).slice(6));
  assert.equal(event.taskId, '2-i-7');
  assert.equal(event.mark.by, 'ivan');
  ctrl.abort();
});

test('static: app fallback, no path escape, missing asset is 404', async () => {
  const page = await fetch(`${base}/qualquer/coisa`);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /<title>app/);
  assert.equal((await fetch(`${base}/assets/nope.js`)).status, 404);
  const escape = await fetch(`${base}/..%2f..%2fns-secret.txt`);
  assert.notEqual(await escape.text(), 'secret');
});
