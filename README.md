# dsh-taskbar-reminder · 任务栏挂账 / 任务持续提醒

**任务栏挂账 · 任务持续提醒：坚决杜绝AI跑偏、忘记任务和指令，每个对话底部常驻任务条，AI 自动挂账未完成的命令/要求/主线，完成打钩隐藏、没做完一直挂着；红点任务逐个攻坚，连续 3 次无进展自动暂停等您意见；点击任务切回主线，跨会话同步同一任务、完成全局隐藏，新旧对话绝不重复干活。**

> Persistent task bar & continuous task reminder for DeepSeek Harness (DSH): put an end to AI drifting off and forgetting tasks or instructions. Every conversation gets a bottom task bar; AI auto-registers unfinished commands/requirements/mainlines and you can add tasks manually. Unfinished tasks stay pinned, ordered by issue time; done tasks get a checkmark and hide. Red-dot tasks are pursued one by one, auto-pausing after 3 no-progress reports and waiting for your call; click a task to return to its mainline, sync the same task across conversations, and finish it once to hide it everywhere — no duplicate work between old and new conversations.

## 它解决什么

- 对话一长、一换窗口，之前交代的“还要做什么”就丢了 → 任务挂在底部，每轮 AI 都被系统提示提醒“红任务优先”。
- 任务做完没人知道、没做完没人催 → 未完成按发出时间排着；标红即进入持续攻坚队列。
- 多件事抢注意力、做一半换一件 → 默认“逐个”模式：只做一个，直到完成或连续 3 次无进展自动暂停，再跳下一个标红任务。
- 旧对话结束、新对话重讲一遍又重复干活 → 同一任务可 `handoff` 同步到新对话任务栏，不复制任务、不丢原记录，任一处完成所有对话同步隐藏。

## 特性

- **AI 自动挂账 + 手动新增**：系统提示常驻“任务栏挂账规则”，AI 识别到新命令/要求/主线时调用 `taskbar_add`；您也可在底部任务栏输入框手动添加。
- **底部常驻条**：注册在 DSH Web 官方会话底部槽 `conversation.composer.dock`，与内置活动/用量等条目共存，不替换、不改宿主。
- **本对话 / 全部**：默认只显示本对话与全局任务，一键切“全部”。
- **按发出时间排序**：未完成任务持续挂着；完成打钩 ✓ 立即隐藏，“已完成 N”可展开回看并 `↺` 恢复。
- **红点标红**：任务前圆点一键标红/取消；支持“全部标红 / 取消全部标红”；标红任务进入持续攻坚队列。
- **三种推进模式**：`one_by_one` 逐个（默认，聚焦一个直到完成/暂停）、`sequential` 依次、`round_robin` 轮番。
- **连续 3 次无进展自动暂停**：AI 用 `taskbar_update(action="progress")` 报进展（清零失败计数；`blocked` 计一次无进展）；连续 3 次 `blocked` → 状态 `paused`（等您意见），自动跳到下一个标红任务。
- **点击任务切回主线**：点击任务名 → 设为当前主线并自动向该会话发送“回到主线任务继续完成”的切回指令；原会话不存在/不可用则 `handoff` 到当前新对话继续。
- **跨会话同步同一任务**：`originSessionId` 保留最初会话、`sessionId` 是当前推进会话、`sessions[]` 记录参与过的所有会话；不新建重复任务；任一处 `done` 后所有对话同步隐藏。
- **纯本地**：任务保存在 `~/.dsh/taskbar-reminder/tasks.json`（可用环境变量 `DSH_TASKBAR_DIR` 或插件配置 `dataDir` 修改）；无网络请求、无遥测、无账号、无密钥。
- **只隐藏不删除**：完成只是 `status=done` 隐藏，记录保留可恢复。

## 安装

**从 npm（发布后）**
```bash
dsh plugin --profile <你的profile> add dsh-taskbar-reminder
```
**从 GitHub Release 安装**
```bash
dsh plugin --profile <你的profile> add https://github.com/zhangyukum/dsh-taskbar-reminder/releases/download/v1.0.0/dsh-taskbar-reminder-1.0.0.tgz
```
**本地目录（开发/试用）**：DSH 插件页 → 添加插件 → 选择本目录（或 `plugin_manager install_bundle`）。

> 安装后自动生效：6 个 `taskbar_*` 工具 + 系统提示常驻“任务栏挂账规则” + 底部 `conversation.composer.dock` 任务栏。

## 怎么用

1. **AI 自动挂账**：您发出新命令/要求/主线，AI 自动 `taskbar_add`；也可以自己点底部输入框手动新增。
2. **标红攻坚**：点任务前圆点标红（或“全部标红”）；AI 用 `taskbar_next` 取下一个标红任务持续做，用 `progress` / `blocked` / `done` 回报。
3. **暂停与恢复**：连续 3 次 `blocked` → 自动暂停显示“等您意见”；您确认方向后由 AI `reopen` 或您在界面点恢复。
4. **点击切回**：点任务名向所在会话发切回指令并跳到该会话；原会话不可用则同一任务切到当前对话继续。
5. **完成收口**：点 ○ 或 AI 调 `done` → 从默认列表隐藏；点“已完成 N”可回看并 `↺` 恢复。

## 6 个工具

| 工具 | 参数 | 作用 |
|---|---|---|
| `taskbar_add` | title(必填), type=command\|requirement\|mainline, note, red, sessionId | 挂账一条命令/要求/任务主线 |
| `taskbar_list` | scope=current\|all, includeDone, sessionId | 列出任务（默认未完成、按发出时间升序） |
| `taskbar_update` | id(必填), action=done\|reopen\|red\|unred\|progress\|blocked\|update\|activate\|handoff\|bind_session, note, title, type, sessionId | 更新任务；progress 清零失败计数；blocked 累计无进展，连续 3 次自动暂停并跳下一个红任务 |
| `taskbar_mode` | mode=one_by_one\|sequential\|round_robin | 设置红任务推进模式（默认逐个） |
| `taskbar_red_all` | red=true\|false | 全部标红 / 取消全部标红 |
| `taskbar_next` | — | 取下一个应做的标红任务并设为当前主线，返回任务详情与推进提示 |

## 数据放在哪

默认 `~/.dsh/taskbar-reminder/`（Windows：`C:\Users\<你>\.dsh\taskbar-reminder\`），可在插件配置 `dataDir` 或环境变量 `DSH_TASKBAR_DIR` 修改。首次启动自动生成空任务表，不覆盖已有文件。

| 文件 | 作用 |
|---|---|
| `tasks.json` | 任务表：`mode`、`activeTaskId`、`rrIndex`、`tasks[]`（id / title / type / sessionId / originSessionId / sessions[] / status / red / fails / lastProgress / createdAt / doneAt …） |
| `_plugin_heartbeat.log` | 插件加载心跳（apply / 工具注册 / 路由注册） |

## 升级

- **语义化版本**：`package.json` 的 `version` 与 GitHub Release tag（`v1.0.5`）、npm 版本一致；每次发版同时发布 GitHub Release 的 `dsh-taskbar-reminder-<version>.tgz` 与 npm 包（双平台同步）。
- **升级方式**：在 DSH 插件管理器中更新；或安装新版本 tgz；或用通用升级器 `--check` 对比已装版本、`--upgrade` 下载 Release tgz → 备份旧版 → 替换 → 自检 → 失败自动回滚。
- **数据向后兼容**：任务数据 `version: 1` 只增字段不删字段；升级前建议备份 `~/.dsh/taskbar-reminder/tasks.json`，升级后旧任务全部保留可恢复。
- **升级后自检**：`node --check index.js`、`node --check client.js`、`node smoke_test.mjs`（23 项断言）应全部通过，并在 DSH 中确认 6 个 `taskbar_*` 工具与底部任务栏仍在。

## 安全与隐私

- 纯本地：无网络请求、无遥测、无账号、无密钥；
- 不自动下单、不改任何生产阈值、不删除任务（完成只隐藏，可恢复）；
- 代码 MIT；公开包不含任何个人数据、本机路径、会话内容。
- `tasks.json` 会记录任务标题与所属会话 id（仅用于本机跨会话同步），数据只存在您本机 `dataDir`。

## 兼容与自测

- DSH `>=0.4.0-rc.1 <0.5.0-0`；已在 DSH 0.4.0-rc.1（Windows）真实页面闭环验证：底部任务栏渲染、手动新增、标红、点击切回（排队指令送达 AI）、完成隐藏、已完成展开与恢复、AI 自动挂账、连续 3 次 blocked 自动暂停并显示“3/3 等您意见”、跨会话 handoff 与全局隐藏。
- 本地冒烟（mock ctx，不依赖 DSH）：
```powershell
node --check index.js
node --check client.js
node smoke_test.mjs
```

## 边界

- 它是 **DSH Web 界面内**的底部常驻任务条，不是 Windows 系统任务栏徽标。
- “AI 自动识别挂账”由注入的系统提示规则 + AI 调用 `taskbar_add` 实现（不是插件内置 NLP 解析器）；即使 AI 某轮未挂账，您仍可手动新增，且任务栏状态、红点队列与暂停逻辑均由插件本地确定性维护。
- 点击任务后的自动切回依赖 DSH 会话接口；原会话不可用时降级为 `handoff` 在当前对话继续，同一任务不会复制。

MIT License © 2026 煜坤仁兄


## v1.0.5 — 兼容 DSH 0.4.0-rc.1
- 依赖声明 `inject` 增加 `webServer`，与面板路由使用的宿主服务对齐；无行为/数据变更。

## v1.0.4 — 标红即让系统解决（一键化）
- **点「● 标红 N · 让系统解决」**：按当前模式（逐个/依次/轮番）生成 `[任务栏] 请按标红队列（模式：…）逐个解决：tXXXX（标题）；…` 指令直接投递到当前对话（不切会话）；右侧提示「已派发标红队列（N 条）给本对话」。
- **红任务状态可见**：红=未解决；红任务显示 `待解决` / `推进中 MM-DD HH:mm`（最近 progress）/ `待复验销项` / `等您意见(paused)`；已完成显示 `已销项·有证据` 或 `已销项` + 证据摘要。
- **完成带复验证据**：`taskbar_update(action="done", note="复验读数/产物路径")` 的 note 存入 `doneNote`，在「已完成」列表回看（未带证据仅标「无证据记录」，不阻断）。
- **可选自动续推（默认关）**：界面「自动续推:关/开(30m)」开关；配置 `~/.dsh/taskbar-reminder/auto-config.json`（`autoResume` 默认 false、`autoResumeMin` 30、`cooldownMin` 30）。开启后本对话红任务超过 `autoResumeMin` 分钟无进展/提醒时自动投递一次 `[任务栏] 自动续推：…`；服务端 `auto_remind` 强制冷却（同一任务每 30 分钟≤1 次）。
- 修复：方案 C 嵌入态下任务栏组件缺少 `_ctx` 导致点击派发抛错的问题（apply 时保存共享 ctx）。
- 冒烟：35 PASS / 0 FAIL（新增 9 条：doneNote、lastProgressAt、auto_remind 非红拒绝/首次成功/冷却拒绝、auto_config 持久化、GET state.auto）。
