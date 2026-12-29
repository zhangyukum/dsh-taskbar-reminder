# Changelog

## 1.0.3 — 2026-12-29

- **可嵌入整理框**：暴露 `window.__dshTaskbarReminder` 组件注册表；已装 dsh-plugin-dock（方案 C 右侧面板整理框）时，自动把「本对话任务」嵌入右侧面板整理框分区（新增 `embedded` / `.dtr-embedded` 样式），并隐藏底部 `composer.dock` 的重复任务栏；未装整理框时照旧在输入框下方显示。
- 改为浅色现代样式（白卡圆角/浅灰胶囊、实色背景不重影、去掉表情图形）；逻辑/数据/工具/API 与 1.0.2 完全一致。

## 1.0.2 — 2026-12-29

- UI fix: bottom taskbar dock now uses opaque DSH theme surface (`--dsw-alias-bg-base`) with z-index/isolation/shadow, so when the conversation scrolls up, content behind the dock is hidden instead of overlapping.
- Bottom dock now lists ONLY tasks belonging to the current conversation (strict `sessionId` / `sessions[]` match); removed the "全部" scope toggle and never shows tasks from other conversations or unowned global tasks.
- "本对话全部标红 / 取消本对话标红" and HTTP `red_all` are scoped to the current conversation's tasks (`sessionId`), never touching other sessions' tasks.

## 1.0.1 — 2026-12-29

- Fix cross-session task bleed (串话): `taskbar_next` now only returns red tasks belonging to the current session or global tasks without `sessionId`; other sessions' red tasks are never returned.
- `pickRed` / `nextTask` accept an optional `sid`; legacy behavior is unchanged when omitted.
- `done` / `blocked` auto-advance re-picks the next red task scoped to the acting session (`a.sessionId`).
- Taskbar list header now shows own-session red count vs total red count.
- System prompt: red-dot priority is scoped to the current session; never execute another session's red tasks; avoid `scope=all` to pull other sessions' tasks.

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
