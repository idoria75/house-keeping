# Questions for after the alpha

Answered 2026-12-16; see **Decisions** at the end. All done in the beta the same day.

Written 2026-12-16 while building the alpha. What the alpha does now is in brackets.

## Tasks and the week

1. **Editing tasks.** The 48 tasks are the fixed template from the design, the same every week.
   Do you want to add, move or delete tasks in the app? For every week, or for one week only
   (a one-off appointment)? [No editing. A change means editing `server/seed-tasks.json` and
   the database by hand.]
2. **Who may mark what.** Should Thai be able to mark Ivan's tasks done (and the other way)?
   [Anyone can mark anything; the app records who did it.]
3. **Show who marked a joint task.** For "Juntos" tasks, should the block say who marked it,
   or should a joint task need both of you to mark it? [Shows "Feito" only; who marked it is
   in the hover text.]
4. **Hours.** The grid shows 7h–23h like the design. Anything earlier or later? Should the
   phone open scrolled to the current hour? [Opens at 7h.]
5. **Work.** "Trabalho" is a task you can mark done, like the dishes. Should it count in the
   "X de 48 concluídas" total, or be shown as a block that is not a task?
6. **Overlaps.** Two tasks of one person at the same time would overlap on screen. The design
   has none. Is that a case to handle?

## Accounts and access

7. **Passwords.** The alpha has two generated passwords in `.env`. Do you want to
   choose your own, change them in the app, or drop passwords (LAN only, just pick a name)?
8. **Outside the house.** Today it works only on the home Wi-Fi (`*.lan`, plain HTTP). Do you
   want it on your phones away from home (VPN such as Tailscale, or a public HTTPS name)?
   This changes the security needs.
9. **Install on the phone.** It has a web manifest, so "Add to Home Screen" works. iPhone
   wants a PNG icon for a nice home screen icon. Which phones do you use?

## Extras

10. **Notifications.** Reminders ("Louça às 21h") or a ping when the other person finishes
    something? These need HTTPS for web push.
11. **History.** A view of past weeks (who did more chores, streaks)? The data is kept, so this
    can be added later without loss.
12. **The name.** "Nossa semana" and the address. Keep them?

## Server

13. **Backup.** Add a daily timer like spendual's (`spendual-backup.timer`) that writes to
    `~/infra/backups/tarefas/`? [Backup is by hand; see CLAUDE.md.]
14. **Monitor.** Add an http monitor in Uptime Kuma for `http://tarefas.lan/health`.
    Monitors are changed in the Kuma UI, so I could not add it.
15. **Git.** Make the folder a git repo (and push somewhere)? [Not a repo.]

## Decisions (interview 2026-12-16)

| # | Topic | Decision (all implemented 2026-12-16) |
|---|---|---|
| 1 | Editing tasks | Edit the weekly template in the app, plus one-off tasks for a single week. |
| 2 | Who marks | Anyone marks any task; the app records who. (No change.) |
| 3 | Joint tasks | One mark is enough; the block shows who marked it. |
| 4 | Hours | Wider grid, 6h to midnight; the phone opens at the current hour. |
| 5 | Work | "Trabalho" stays on the grid, cannot be ticked, not counted in the total. |
| 6 | Overlaps | Overlapping tasks of one person sit side by side, like a calendar. |
| 7 | Passwords | Keep passwords; each person can change their own in the app. |
| 8 | Away from home | Home network only for now. |
| 9 | Phones | One iPhone, one Android: add PNG icons and iOS home-screen settings. |
| 10 | Notifications | Not now (would need HTTPS). |
| 11 | History | Simple stats (done per person, completion % over weeks) plus delay stats. A task counts as late only if it was marked on a later day than scheduled; "advance" = marked on an earlier day (assumed). |
| 12 | Name | Address `tarefas.lan`; folder, project and volume renamed to `tarefas`. App renamed to "Tarefas" later the same day. |
| 13 | Backup | Daily user systemd timer at 03:00 to `~/infra/backups/tarefas/`, keep 30 days. |
| 14 | Monitor | The user adds the Kuma monitor: http, `http://tarefas.lan/health`. Not done yet. |
| 15 | Git | Local repo, first commit without `.env`, no remote. |

## Later requests (2026-12-16)

- App renamed to "Tarefas".
- "Lista" view: the week's tasks as cards, sorted by day and time, no work blocks.
- "Atenção" view: high-priority tasks to do and late tasks. Priority is a flag set per
  task (assumed meaning of "higher priority"); late = not done and its end time passed,
  shown week only (assumed). Open: also list last week's undone tasks?
- All tasks cleared to start fresh (backup `pre-clear-2026-12-16.db`); the design's seed
  tasks now load only into a brand-new database.
- Weekly tasks: edit or delete "Só esta semana" or "Esta e as próximas". The editor starts
  on "Só esta semana" (assumed: the choice that changes the least).
- "Prioridade alta": its explanation now sits on its own line.
- User settings ("Trocar senha", "Sair") moved to a side menu, opened by the round button
  with the person's initial.
