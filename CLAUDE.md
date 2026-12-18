# tarefas

Shared weekly planner for Ivan and Thai, named "Tarefas" (was "Nossa semana" until
2026-12-16). Folder, project and address are `tarefas`. Built 2026-12-16 from the Claude Design file
https://claude.ai/artifact/HHDdHn6XG5WC7mLgwZif6V (`project/Main.dc.html` desktop,
`project/Mobile.dc.html` mobile). Decisions from the post-alpha interview: `QUESTIONS.md`.

UI text is Portuguese (pt-BR). Code, comments and these notes are English.

## Here

- Project `tarefas`, one container `app`, image `tarefas:latest`, memory limit 128 MB.
- Port 8100 -> http://tarefas.lan (Caddy block in `../caddy/conf/Caddyfile`).
- Data: volume `tarefas_data`, SQLite `/data/tarefas.db` (WAL mode).
- Settings in `.env` (mode 600): `IVAN_PASSWORD`, `THAI_PASSWORD`, `SESSION_SECRET`, `TZ`.
  See `.env.example`. Apply with `docker compose up -d` (`restart` does not reload `.env`).
- Git: branch `main`, remote `origin` = git@github.com:idoria75/house-keeping.git (public).
  Identity set in the repo only.
- Leftover: volume `nossa-semana_data` (the alpha data, copied to `tarefas_data` on
  2026-12-16). Unused. Only the user removes volumes.

## How it works

- `server/` Node 24, no npm dependencies: `node:http` + `node:sqlite`.
  - `db.mjs` schema, migrations by `PRAGMA user_version` (rebuilds run with foreign keys
    off, then `foreign_key_check`). Seeds `seed-tasks.json` (48 tasks of the design) from
    week 2026-12-14 only into a brand-new database (user_version 0), so an emptied one stays
    empty. The live tasks were cleared on 2026-12-16 at the users' request (backup
    `../backups/tarefas/pre-clear-2026-12-16.db`).
  - `app.mjs` API, login, live updates, static files. `GET /health` (no login).
  - `backup.mjs`, `reset-password.mjs` are run by hand or by the timer.
- `web/` React + Vite. Three views, chosen per device (localStorage `tarefas-visao`):
  - grid: the week (width >= 900px) or one day (narrower), as in the design;
  - "Lista": the week's cards sorted by day and time, without work. Circle marks done,
    tap on the card edits. On the phone the day strip jumps to that day.
  - "Atenção": high-priority tasks still to do, then late tasks.
  `#/numeros` is the stats page. The round button with the person's initial (top right)
  opens the side menu: "Trocar senha", "Sair".

### Tasks

- Weekly tasks show from `from_week` up to, not including, `until_week`; one-off tasks
  only in `week`. Weeks are named by their Monday.
- Editing or deleting a weekly task asks for a scope (`scope` in the PATCH body, `?scope=`
  on DELETE; the editor defaults to "Só esta semana"):
  - `week`: only the week shown. The task loses that week (earlier weeks keep the id, later
    weeks go on as a copy that takes their marks); an edit puts a one-off in its place
    that takes this week's mark.
  - `onward` (API default): from the week shown on. An edit splits the task (old version
    ends, new one starts, later marks move over).
  Either way past weeks and their stats never change. Adding a task takes effect from
  the week shown.
- `priority` (0/1, schema v3): "Prioridade alta", set in the task editor. Shown as "!" on the
  grid and as a badge on cards. Work cannot have it.
- Late (client only, `web/src/lib/tasks.js`): not done, not work, and its end time has
  passed. Only the shown week is looked at.
- Kinds: `duty`, `leisure`, `work`. Work is drawn striped, cannot be marked and is left
  out of every total.
- Layout (`web/src/lib/layout.js`): Ivan left half, Thai right, joint full width. If one
  person's tasks overlap, only that half splits. If a joint task overlaps a personal
  one, that group shares the full width.

### People

- Login: pick Ivan or Thai + password. Signed cookie (user, password version, expiry),
  1 year, HttpOnly. 10 wrong passwords in 15 min lock that name for 15 min.
- Passwords start as the ones in `.env`. Once someone changes theirs in the app (scrypt
  hash in table `users`), `.env` no longer applies to them, and their other sessions end.
- Forgotten password: `docker compose exec app node server/reset-password.mjs ivan`
  (back to the `.env` password, ends that person's sessions).
- Changing `SESSION_SECRET` logs both people out.
- Anyone may mark any task; the mark keeps who and when. Joint tasks show who.

### Sync and stats

- Live sync: Server-Sent Events on `/api/stream` (`mark` and `tasks` events). The client
  refetches after a reconnect and when the tab becomes visible.
- Stats: per week, countable tasks per person and done counts. A done task is early /
  on the day / late by the calendar day it was marked on (server `TZ`) against its
  planned day.
- Week math in the browser runs in local time.

## Work

Node is not installed on the host. Use containers:

```
# server tests
docker run --rm -v "$PWD/server:/app/server:ro" -w /app node:24-alpine node --test 'server/test/*.test.mjs'
# web tests + build
docker run --rm -u "$(id -u):$(id -g)" -e npm_config_cache=/tmp/npm -v "$PWD/web:/web" -w /web node:24-alpine sh -c 'npm test && npm run build'
rm -rf web/dist
# deploy (site down a few seconds); back up first when the schema changes
docker compose up -d --build
```

Dev with hot reload: run the server on :8100 and `npm run dev` in `web/` (Vite proxies `/api`).

## Backup

- User timer `tarefas-backup.timer`, daily 03:00 America/Sao_Paulo, `Persistent=true`.
  Units are kept in `systemd/` and copied to `~/.config/systemd/user/`.
- `scripts/backup.sh` writes `~/infra/backups/tarefas/tarefas-YYYY-MM-DD.db` and deletes
  its own daily files older than 30 days. Same disk as the data: copy elsewhere too.
- Check: `systemctl --user list-timers tarefas-backup.timer`.
- Restore: stop the app (site down until it starts again), copy the file into the volume
  as `/data/tarefas.db`, remove `-wal`/`-shm`, start.

## Monitor

Uptime Kuma: http monitor on `http://tarefas.lan/health`. Added by the user in the Kuma UI.
