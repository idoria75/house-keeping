// HTTP API, live updates (Server-Sent Events) and the built web app.
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DAY_END, DAY_START } from './db.mjs';

export const USERS = ['ivan', 'thai'];
const COOKIE = 'ns_session';
const SESSION_DAYS = 365;
const MAX_BODY = 4096;
const LOCK_AFTER = 10; // failed logins per user ...
const LOCK_MS = 15 * 60 * 1000; // ... within this window lock that user for the same time

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.txt': 'text/plain; charset=utf-8',
};

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin',
  'Content-Security-Policy':
    "default-src 'self'; img-src 'self' data:; font-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
};

// ---- sessions: "<user>.<password version>.<expiry seconds>.<hmac>" in an HttpOnly cookie ----
// Changing a password raises its version, which ends the other sessions of that person.

const hmac = (secret, value) => crypto.createHmac('sha256', secret).update(value).digest('base64url');

function sameText(a, b) {
  // Hash first so lengths match and the time does not depend on the content.
  const ha = crypto.createHash('sha256').update(String(a)).digest();
  const hb = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}

export function makeToken(secret, user, version = 0, now = Date.now()) {
  const value = `${user}.${version}.${Math.floor(now / 1000) + SESSION_DAYS * 86400}`;
  return `${value}.${hmac(secret, value)}`;
}

// Returns { user, version } or null. Alpha tokens ("<user>.<exp>.<hmac>") count as version 0.
export function readToken(secret, token, now = Date.now()) {
  const parts = String(token || '').split('.');
  if (parts.length === 3) parts.splice(1, 0, null);
  if (parts.length !== 4) return null;
  const [user, version, exp, mac] = parts;
  if (!USERS.includes(user) || !/^\d+$/.test(exp) || (version !== null && !/^\d+$/.test(version))) return null;
  const signed = version === null ? `${user}.${exp}` : `${user}.${version}.${exp}`;
  if (!sameText(mac, hmac(secret, signed))) return null;
  if (Number(exp) * 1000 < now) return null;
  return { user, version: Number(version ?? 0) };
}

// ---- passwords set in the app: scrypt ----

const SCRYPT = { N: 16384, r: 8, p: 1 };

export function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 32, SCRYPT);
  return `scrypt$${SCRYPT.N}$${salt.toString('base64url')}$${hash.toString('base64url')}`;
}

export function checkHash(password, stored) {
  const [alg, n, salt, hash] = String(stored).split('$');
  if (alg !== 'scrypt') return false;
  const want = Buffer.from(hash, 'base64url');
  const got = crypto.scryptSync(password, Buffer.from(salt, 'base64url'), want.length, { ...SCRYPT, N: Number(n) });
  return crypto.timingSafeEqual(got, want);
}

function cookies(req) {
  const out = {};
  for (const part of (req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  }
  return out;
}

// ---- helpers ----

export function isMonday(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s && d.getUTCDay() === 1;
}

const quarter = (x) => typeof x === 'number' && Number.isFinite(x) && Number.isInteger(x * 4);

// Checks a task from a request body; returns the clean fields.
function taskFields(b) {
  const title = typeof b.title === 'string' ? b.title.trim().replace(/\s+/g, ' ') : '';
  if (!title || title.length > 60) throw new HttpError(400, 'O nome deve ter de 1 a 60 letras.');
  if (!['ivan', 'thai', 'both'].includes(b.who)) throw new HttpError(400, 'Escolha de quem é a tarefa.');
  if (!['duty', 'leisure', 'work'].includes(b.kind)) throw new HttpError(400, 'Escolha o tipo da tarefa.');
  if (!Number.isInteger(b.day) || b.day < 0 || b.day > 6) throw new HttpError(400, 'Escolha o dia.');
  if (!quarter(b.start) || !quarter(b.end) || b.start < DAY_START || b.end > DAY_END || b.end <= b.start) {
    throw new HttpError(400, `Horário inválido: entre ${DAY_START}h e ${DAY_END}h, de 15 em 15 minutos, fim depois do início.`);
  }
  if (b.priority !== undefined && typeof b.priority !== 'boolean') throw new HttpError(400, '"priority" deve ser true ou false.');
  return { title, who: b.who, kind: b.kind, day: b.day, start: b.start, end: b.end, priority: b.priority === true };
}

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function send(res, status, body, headers = {}) {
  const data = body === undefined ? '' : JSON.stringify(body);
  res.writeHead(status, {
    ...SECURITY_HEADERS,
    'Cache-Control': 'no-store',
    ...(body === undefined ? {} : { 'Content-Type': 'application/json; charset=utf-8' }),
    ...headers,
  });
  res.end(data);
}

// For a weekly task: 'week' = only the week shown, 'onward' = from it on (the default).
function scopeParam(v) {
  if (v === undefined || v === null) return 'onward';
  if (v !== 'week' && v !== 'onward') throw new HttpError(400, '"scope" deve ser "week" ou "onward".');
  return v;
}

async function readJson(req) {
  // A JSON content type also blocks cross-site form posts (they cannot set it).
  if (!/^application\/json\b/i.test(req.headers['content-type'] || '')) {
    throw new HttpError(415, 'Envie JSON.');
  }
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw new HttpError(413, 'Pedido grande demais.');
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
  } catch {
    throw new HttpError(400, 'JSON inválido.');
  }
}

// ---- the app ----

/**
 * @param {object} opts
 * @param {ReturnType<import('./db.mjs').openDb>} opts.store
 * @param {Record<string,string>} opts.passwords  { ivan: '...', thai: '...' }
 * @param {string} opts.secret                    signs the session cookie
 * @param {string} [opts.staticDir]               built web app; omitted in tests
 */
export function createApp({ store, passwords, secret, staticDir }) {
  const streams = new Set();
  const failures = new Map(); // user -> { count, since }

  const heartbeat = setInterval(() => {
    for (const res of streams) res.write(': ping\n\n');
  }, 25_000);
  heartbeat.unref();

  function broadcast(event) {
    const line = `data: ${JSON.stringify(event)}\n\n`;
    for (const res of streams) res.write(line);
  }

  function sessionUser(req) {
    const t = readToken(secret, cookies(req)[COOKIE]);
    return t && t.version === store.password(t.user).version ? t.user : null;
  }

  function checkPassword(user, password) {
    if (typeof password !== 'string') return false;
    const { hash } = store.password(user);
    return hash ? checkHash(password, hash) : sameText(password, passwords[user]);
  }

  const sessionCookie = (user) =>
    `${COOKIE}=${makeToken(secret, user, store.password(user).version)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}`;

  function weekParam(w) {
    if (!isMonday(w)) throw new HttpError(400, 'A semana deve ser uma segunda-feira (AAAA-MM-DD).');
    return w;
  }

  function requireUser(req) {
    const user = sessionUser(req);
    if (!user) throw new HttpError(401, 'Entre de novo.');
    return user;
  }

  function locked(user) {
    const f = failures.get(user);
    if (!f) return false;
    if (Date.now() - f.since > LOCK_MS) {
      failures.delete(user);
      return false;
    }
    return f.count >= LOCK_AFTER;
  }

  function fail(user) {
    const f = failures.get(user);
    if (!f || Date.now() - f.since > LOCK_MS) failures.set(user, { count: 1, since: Date.now() });
    else f.count++;
  }

  async function api(req, res, url) {
    const { pathname } = url;
    const method = req.method;

    if (pathname === '/api/session' && method === 'GET') {
      return send(res, 200, { user: sessionUser(req) });
    }

    if (pathname === '/api/login' && method === 'POST') {
      const { user, password } = await readJson(req);
      if (!USERS.includes(user)) throw new HttpError(400, 'Quem é você?');
      if (locked(user)) throw new HttpError(429, 'Muitas tentativas. Espere 15 minutos.');
      if (!checkPassword(user, password)) {
        fail(user);
        throw new HttpError(401, 'Senha errada.');
      }
      failures.delete(user);
      return send(res, 200, { user }, { 'Set-Cookie': sessionCookie(user) });
    }

    if (pathname === '/api/logout' && method === 'POST') {
      return send(res, 200, { user: null }, { 'Set-Cookie': `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0` });
    }

    // Everything below needs a session.
    const user = requireUser(req);

    if (pathname === '/api/password' && method === 'POST') {
      const { current, next } = await readJson(req);
      if (locked(user)) throw new HttpError(429, 'Muitas tentativas. Espere 15 minutos.');
      if (!checkPassword(user, current)) {
        fail(user);
        throw new HttpError(400, 'A senha atual está errada.');
      }
      if (typeof next !== 'string' || next.length < 8 || next.length > 200) {
        throw new HttpError(400, 'A nova senha deve ter de 8 a 200 caracteres.');
      }
      failures.delete(user);
      store.setPassword(user, hashPassword(next));
      // New cookie for this device; the person's other sessions end.
      return send(res, 200, { user }, { 'Set-Cookie': sessionCookie(user) });
    }

    if (pathname === '/api/stats' && method === 'GET') {
      const to = weekParam(url.searchParams.get('to'));
      const count = Number(url.searchParams.get('weeks') || 8);
      if (!Number.isInteger(count) || count < 1 || count > 52) throw new HttpError(400, 'weeks: de 1 a 52.');
      return send(res, 200, { weeks: store.stats(to, count) });
    }

    let m = pathname.match(/^\/api\/weeks\/([^/]+)$/);
    if (m && method === 'GET') {
      const week = weekParam(m[1]);
      return send(res, 200, { week, tasks: store.tasks(week), done: store.marks(week) });
    }

    m = pathname.match(/^\/api\/weeks\/([^/]+)\/tasks$/);
    if (m && method === 'POST') {
      const week = weekParam(m[1]);
      const body = await readJson(req);
      const task = store.addTask(taskFields(body), week, body.weekly !== false);
      broadcast({ type: 'tasks', week, by: user });
      return send(res, 201, { task });
    }

    m = pathname.match(/^\/api\/weeks\/([^/]+)\/tasks\/([^/]+)$/);
    if (m) {
      const week = weekParam(m[1]);
      let taskId;
      try {
        taskId = decodeURIComponent(m[2]);
      } catch {
        throw new HttpError(400, 'Endereço inválido.');
      }
      const task = store.taskInWeek(taskId, week);
      if (!task) throw new HttpError(404, 'Tarefa não encontrada nesta semana.');

      if (method === 'PUT') {
        const { done } = await readJson(req);
        if (typeof done !== 'boolean') throw new HttpError(400, '"done" deve ser true ou false.');
        if (task.kind === 'work') throw new HttpError(400, 'Trabalho não se marca como feito.');
        const mark = store.setDone(week, taskId, done, user);
        broadcast({ type: 'mark', week, taskId, mark });
        return send(res, 200, { week, taskId, mark });
      }
      if (method === 'PATCH') {
        const body = await readJson(req);
        const changed = store.editTask(taskId, taskFields(body), week, scopeParam(body.scope));
        broadcast({ type: 'tasks', week, by: user });
        return send(res, 200, { task: changed });
      }
      if (method === 'DELETE') {
        store.deleteTask(taskId, week, scopeParam(url.searchParams.get('scope') ?? undefined));
        broadcast({ type: 'tasks', week, by: user });
        return send(res, 204);
      }
    }

    if (pathname === '/api/stream' && method === 'GET') {
      res.writeHead(200, {
        ...SECURITY_HEADERS,
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-store',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      });
      res.write('retry: 3000\n\n');
      streams.add(res);
      req.on('close', () => streams.delete(res));
      return;
    }

    throw new HttpError(404, 'Não encontrado.');
  }

  function serveStatic(req, res, url) {
    if (!staticDir || (req.method !== 'GET' && req.method !== 'HEAD')) {
      throw new HttpError(404, 'Não encontrado.');
    }
    let rel;
    try {
      rel = decodeURIComponent(url.pathname);
    } catch {
      throw new HttpError(400, 'Endereço inválido.');
    }
    const root = path.resolve(staticDir);
    let file = path.resolve(root, `.${rel}`);
    if (file !== root && !file.startsWith(root + path.sep)) throw new HttpError(404, 'Não encontrado.');

    let stat = fs.statSync(file, { throwIfNoEntry: false });
    if (!stat || stat.isDirectory()) {
      // Unknown paths without an extension get the app (client-side views).
      if (path.extname(rel) && !stat) throw new HttpError(404, 'Não encontrado.');
      file = path.join(root, 'index.html');
      stat = fs.statSync(file, { throwIfNoEntry: false });
      if (!stat) throw new HttpError(404, 'Não encontrado.');
    }

    const hashed = file.startsWith(path.join(root, 'assets') + path.sep);
    res.writeHead(200, {
      ...SECURITY_HEADERS,
      'Content-Type': MIME[path.extname(file)] || 'application/octet-stream',
      'Content-Length': stat.size,
      'Cache-Control': hashed ? 'public, max-age=31536000, immutable' : 'no-cache',
    });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).pipe(res);
  }

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    try {
      if (url.pathname === '/health') {
        return send(res, store.ping() ? 200 : 503, { ok: true });
      }
      if (url.pathname.startsWith('/api/')) return await api(req, res, url);
      return serveStatic(req, res, url);
    } catch (err) {
      if (err instanceof HttpError) return send(res, err.status, { error: err.message });
      console.error(err);
      if (!res.headersSent) send(res, 500, { error: 'Erro no servidor.' });
      else res.end();
    }
  });

  server.on('close', () => clearInterval(heartbeat));

  // Open event streams would keep close() waiting forever.
  server.shutdown = () =>
    new Promise((resolve) => {
      for (const res of streams) res.end();
      streams.clear();
      server.close(() => resolve());
      server.closeIdleConnections();
    });

  return server;
}
