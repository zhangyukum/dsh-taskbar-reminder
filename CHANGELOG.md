# Changelog

## 1.0.0 — 2026-12-29

- First public release.
- Persistent per-conversation bottom task bar via the DSH Web `conversation.composer.dock` slot (coexists with built-in entries).
- AI auto task registration (`taskbar_add`) + manual add from the dock input.
- Default "this conversation" scope + one-click switch to "all".
- Unfinished tasks ordered by issue time; done checkmark hides; "已完成 N" expands for review with `↺` restore (records are never deleted).
- Red-dot priority queue with three modes: `one_by_one` (default), `sequential`, `round_robin`; `全部标红` / `取消全部标红`.
- 3 consecutive no-progress reports (`blocked`) auto-pause the task ("等您意见") and move to the next red task; `progress` resets the failure count.
- Click a task to activate it and queue a "continue this mainline" instruction to its session; cross-session jump via `openSession`.
- Cross-session `handoff`: the same task id is synced to a new conversation (keeps `originSessionId`, tracks `sessions[]`, no duplicate task); finishing it in any conversation hides it everywhere.
- Local-only storage in `~/.dsh/taskbar-reminder/tasks.json` (override with `dataDir` or `DSH_TASKBAR_DIR`); zero network, zero telemetry, zero credentials.
- Verified on DSH 0.4.0-rc.1 (Windows): 6 tools + route + system prompt section registered; real UI closed-loop test (add → red → click switch-back → progress → done → hidden → completed review → restore → 3×blocked auto-pause); mock-ctx smoke test 23 PASS / 0 FAIL.
