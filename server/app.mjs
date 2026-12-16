// HTTP API, live updates (Server-Sent Events) and the built web app.
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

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

// ---- sessions: "<user>.<expiry seconds>.<hmac>" in an HttpOnly cookie ----

const hmac = (secret, value) => crypto.createHmac('sha256', secret).update(value).digest('base64url');

function sameText(a, b) {
  // Hash first so lengths match and the time does not depend on the content.
  const ha = crypto.createHash('sha256').update(String(a)).digest();
  const hb = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}

export function makeToken(secret, user, now = Date.now()) {
  const value = `${user}.${Math.floor(now / 1000) + SESSION_DAYS * 86400}`;
  return `${value}.${hmac(secret, value)}`;
}

export function readToken(secret, token, now = Date.now()) {
  const parts = String(token || '').split('.');
  if (parts.length !== 3) return null;
  const [user, exp, mac] = parts;
  if (!USERS.includes(user) || !/^\d+$/.test(exp)) return null;
  if (!sameText(mac, hmac(secret, `${user}.${exp}`))) return null;
  if (Number(exp) * 1000 < now) return null;
  return user;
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
    return readToken(secret, cookies(req)[COOKIE]);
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
      if (typeof password !== 'string' || !sameText(password, passwords[user])) {
        fail(user);
        throw new HttpError(401, 'Senha errada.');
      }
      failures.delete(user);
      const cookie = `${COOKIE}=${makeToken(secret, user)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}`;
      return send(res, 200, { user }, { 'Set-Cookie': cookie });
    }

    if (pathname === '/api/logout' && method === 'POST') {
      return send(res, 200, { user: null }, { 'Set-Cookie': `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0` });
    }

    // Everything below needs a session.
    const user = requireUser(req);

    if (pathname === '/api/tasks' && method === 'GET') {
      return send(res, 200, store.tasks());
    }

    let m = pathname.match(/^\/api\/weeks\/([^/]+)$/);
    if (m && method === 'GET') {
      if (!isMonday(m[1])) throw new HttpError(400, 'A semana deve ser uma segunda-feira (AAAA-MM-DD).');
      return send(res, 200, { week: m[1], done: store.week(m[1]) });
    }

    m = pathname.match(/^\/api\/weeks\/([^/]+)\/tasks\/([^/]+)$/);
    if (m && method === 'PUT') {
      const week = m[1];
      const taskId = decodeURIComponent(m[2]);
      if (!isMonday(week)) throw new HttpError(400, 'A semana deve ser uma segunda-feira (AAAA-MM-DD).');
      if (!store.hasTask(taskId)) throw new HttpError(404, 'Tarefa não encontrada.');
      const { done } = await readJson(req);
      if (typeof done !== 'boolean') throw new HttpError(400, '"done" deve ser true ou false.');
      const mark = store.setDone(week, taskId, done, user);
      broadcast({ type: 'mark', week, taskId, mark });
      return send(res, 200, { week, taskId, mark });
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
