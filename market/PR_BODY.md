## Add plugin: dsh-taskbar-reminder

**Repo:** https://github.com/zhangyukum/dsh-taskbar-reminder
**Release:** https://github.com/zhangyukum/dsh-taskbar-reminder/releases/tag/v1.0.5
**Category:** workflow

### 简介
**任务栏挂账 · 任务持续提醒**：坚决杜绝AI跑偏、忘记任务和指令——每个对话常驻任务栏，AI 自动挂账未完成的命令/要求/主线；红点任务可一键「● 标红 N · 让系统解决」按当前模式向本对话投递队列指令，逐条攻坚；完成带证据销项、没做完一直挂着；会话隔离，不碰其他对话的任务。

### v1.0.5 兼容性补丁
- 依赖声明 `inject` 增加 `webServer`，与面板路由所用宿主服务对齐（DSH 0.4.0-rc.1）。无行为/配置变更。

### v1.0.4 新功能（标红即让系统解决）
- **「● 标红 N」改为可点按钮「● 标红 N · 让系统解决」**：点一下按当前模式（逐个/依次/轮番）向当前对话投递 `[任务栏] 请按标红队列（模式：…）逐个解决：tXXXX（标题）；…` 指令（不切会话），界面提示「已派发标红队列（N 条）给本对话」
- **红任务状态可见**：红=未解决；显示 `待解决` / `推进中 MM-DD HH:mm` / `待复验销项` / `等您意见(paused)`；已完成显示 `已销项·有证据` / `已销项` + 证据摘要
- **完成需带复验证据（可回看）**：`taskbar_update(action="done", note="复验读数/产物路径")` 的 note 存入 `doneNote`，在「已完成」列表回看
- **可选自动续推（默认关，可开关）**：`auto-config.json`（autoResume=false / autoResumeMin=30 / cooldownMin=30）；开启后本对话红任务超 30 分钟无进展/提醒自动投递一次 `[任务栏] 自动续推：…`；服务端 `auto_remind` 强制同一任务 30 分钟冷却
- 修复：方案 C 嵌入态下缺少 `_ctx` 导致点击派发抛错（共享 ctx）
- 保留：点任务标题切回主线、跨会话 handoff、会话隔离 red_all、连续 3 次 blocked 暂停、右侧面板嵌入样式

### 验证
- `node --check index.js`、`client.js` rc=0；`node smoke_test.mjs` **35 PASS / 0 FAIL**（新增 9 条：doneNote、lastProgressAt、auto_remind 非红拒绝/首次成功/冷却拒绝、auto_config 持久化、GET state.auto）
- 真实界面：右侧面板点「● 标红 1 · 让系统解决」→ 提示「已派发标红队列（1 条）给本对话」+ 输入框上方排队消息出现 `[任务栏] 请按标红队列（模式：逐个）逐个解决：t0039…`；截图证据；t0039 带 doneNote 销项

### 兼容
DSH `>=0.4.0-rc.1 <0.5.0-0`，Node ≥18；MIT License。
