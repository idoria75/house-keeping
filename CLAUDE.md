# nossa-semana

Shared weekly planner for Ivan and Thai. Built 2026-12-16 from the Claude Design file
https://claude.ai/artifact/HHDdHn6XG5WC7mLgwZif6V (`project/Main.dc.html` desktop,
`project/Mobile.dc.html` mobile). Status: alpha. Open questions: `QUESTIONS.md`.

UI text is Portuguese (pt-BR). Code, comments and these notes are English.

## Here

- Project `nossa-semana`, one container `app`, image `nossa-semana:latest`, memory limit 128 MB.
- Port 8100 -> http://nossa-semana.lan (Caddy block in `../caddy/conf/Caddyfile`).
- Data: volume `nossa-semana_data`, SQLite file `/data/nossa-semana.db` (WAL mode).
- Settings in `.env` (mode 600): `IVAN_PASSWORD`, `THAI_PASSWORD`, `SESSION_SECRET`, `TZ`.
  See `.env.example`. Apply with `docker compose up -d` (`restart` does not reload `.env`).
- Changing `SESSION_SECRET` logs both people out. Changing a password does not.
- Not a git repo yet.

## How it works

- `server/` Node 24, no npm dependencies: `node:http` + `node:sqlite`.
  - `db.mjs` schema (migrations by `PRAGMA user_version`), seeds `seed-tasks.json` (the 48
    tasks of the design) only when the tasks table is empty.
  - `app.mjs` API, login, live updates, static files.
  - `GET /health` (no login, checks the database).
- `web/` React + Vite. Width >= 900px shows the week (desktop design), narrower shows
  one day (mobile design). Same app, same URL.
- Login: pick Ivan or Thai + that person's password. Signed cookie, 1 year, HttpOnly.
  10 wrong passwords in 15 min lock that name for 15 min.
- A mark is per week (Monday's date) and task: `completions(week, task_id, done_by, done_at)`.
  Either person can mark or unmark any task; the mark keeps who did it (shown on hover
  and to screen readers).
- Live sync: Server-Sent Events on `/api/stream`. A change appears on the other phone at once.
  The client refetches the week when the stream reconnects or the tab becomes visible.
- Week math runs in the browser's local time. `TZ` only affects server logs.

## Work

Node is not installed on the host. Use containers:

```
# server tests
docker run --rm -v "$PWD/server:/app/server:ro" -w /app node:24-alpine node --test 'server/test/*.test.mjs'
# web tests + build
docker run --rm -u "$(id -u):$(id -g)" -e npm_config_cache=/tmp/npm -v "$PWD/web:/web" -w /web node:24-alpine sh -c 'npm test && npm run build'
# deploy
docker compose up -d --build
```

Dev with hot reload: run the server on :8100 and `npm run dev` in `web/` (Vite proxies `/api`).

## Backup

No timer yet (see QUESTIONS.md). By hand, safe while running:

```
docker compose exec app node server/backup.mjs /tmp/ns.db
docker compose cp app:/tmp/ns.db ../backups/nossa-semana/nossa-semana-$(date +%F).db
docker compose exec app rm /tmp/ns.db
```

Restore: stop the app (the site is down until it starts again, a few seconds),
copy the file in as `/data/nossa-semana.db`, remove `-wal`/`-shm`, start.
