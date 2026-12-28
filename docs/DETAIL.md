# 任务栏挂账 · 任务持续提醒（dsh-taskbar-reminder）

**使命：坚决杜绝 AI 跑偏、忘记任务和指令。** 在 DSH 每个对话底部常驻一条任务条，把您发出的命令、要求、任务主线挂住，直到完成；点击任务切回主线，跨会话同步同一任务、完成全局隐藏，新旧对话绝不重复干活。

## 它解决什么
- 对话很长、换了窗口或新开会话，之前交代过还没做完的事会被忘记、漏掉、重复做。
- 需要把“未完成的事”持续摆在眼前，并且让 AI 每一轮都优先推进标红任务。

## 位置与形态
- 注册在 DSH Web 会话底部槽 `conversation.composer.dock`（与内置活动/用量等条目共存，不替换宿主界面），不是 Windows 系统任务栏徽标。
- 面板包含：`本对话 / 全部` 切换、模式下拉（`逐个 / 依次 / 轮番`）、`全部标红 / 取消全部标红`、`已完成 N` 展开/隐藏、红点 `●`、任务名、完成 `○`、已完成 `↺` 恢复、手动新增输入框与 `添加`。

## 功能
- **AI 自动挂账 + 手动新增**：AI 识别到新命令/要求/主线时调用 `taskbar_add`；您也可在任务栏底部输入框手动添加。
- **按发出时间排序**：未完成任务持续挂着；完成打钩（✓）后自动隐藏，可点“已完成 N”展开回看并恢复。
- **本对话 / 全部**：默认只显示本对话任务与全局任务，可一键切“全部”。
- **红点标红**：点任务前圆点标红/取消；支持“全部标红/取消全部标红”。标红任务成为持续攻坚队列。
- **三种推进模式**：逐个（默认，聚焦一个直到完成/暂停）、依次（按发出时间）、轮番（轮流推进）。
- **连续 3 次无进展自动暂停**：AI 用 `taskbar_update(action="progress")` 报告进展（失败计数清零）或 `action="blocked"`（连续无进展 +1）；连续 3 次无进展 → 暂停等用户意见并自动跳到下一个标红任务。
- **点击任务切回主线**：点击任务名 → 设为当前主线并向所在会话发送“切回该任务继续做”；任务绑定原会话时跨会话跳转；原会话已不可用则 `handoff` 到当前新对话继续。
- **跨会话同一任务同步**：`originSessionId` 保留最初会话、`sessionId` 为当前推进会话、`sessions[]` 记录参与过的所有会话；不新建重复任务；任一处打钩完成后所有对话同步隐藏，避免重复干活。
- **纯本地**：任务保存在 `~/.dsh/taskbar-reminder/tasks.json`（可用配置 `dataDir` 或环境变量 `DSH_TASKBAR_DIR` 修改）；无网络请求、无遥测、无账号、无密钥。
- **不删除**：完成只置 `status=done` 隐藏，记录保留，可 `reopen` 或在界面点 `↺` 恢复。

## 工具（6 个）
| 工具 | 作用 |
|---|---|
| `taskbar_add` | 挂账新任务（title/type/red/note/sessionId） |
| `taskbar_list` | 列出任务（scope=current/all，includeDone） |
| `taskbar_update` | 更新任务：done/reopen/red/unred/progress/blocked/update/activate/handoff/bind_session |
| `taskbar_mode` | 设置模式 one_by_one/sequential/round_robin |
| `taskbar_red_all` | 全部标红/取消标红 |
| `taskbar_next` | 取下一个应做的标红任务并设为当前主线 |

## 数据与接口
- 数据目录默认 `~/.dsh/taskbar-reminder/`，核心文件 `tasks.json`：`{version, seq, mode, activeTaskId, rrIndex, tasks[]}`；任务字段包含 `id/title/type/sessionId/originSessionId/sessions/source/status/red/fails/lastProgress/createdAt/updatedAt/doneAt/pauseReason` 等。
- 底部任务栏通过 Host 路由 `/dsh-taskbar-reminder/api`（GET 读状态，POST 执行 add/update/done/reopen/red/unred/progress/blocked/activate/click/handoff/red_all/mode/next）读写同一份数据，与 AI 工具共用逻辑。
- 系统提示常驻段：`任务栏挂账（dsh-taskbar-reminder）`，告知 AI 何时 `taskbar_add`、如何 `progress/blocked/done`、红任务优先与先 `taskbar_list` 查重。

## 升级
- 版本语义化：`package.json version` 与 GitHub Release tag、npm 版本同步；每次发版同时上传 GitHub Release 的 `dsh-taskbar-reminder-<version>.tgz` 并发布 npm。
- 升级方式：DSH 插件管理器中更新 / 安装新版本 tgz / 通用升级器（`--check` 比对版本、`--upgrade` 备份旧版后替换、自检、失败回滚）。
- 数据向后兼容：`tasks.json` 的 `version: 1` 只增字段不删字段；升级前建议备份数据目录，升级后旧任务保留。
- 升级后自检：`node --check index.js`、`node --check client.js`、`node smoke_test.mjs` 应全部通过，并在 DSH 中确认底部任务栏与 6 个 `taskbar_*` 工具仍在。

## 边界与隐私
- 仅 DSH Web 界面内（底部槽 `conversation.composer.dock`），不是 Windows 系统任务栏徽标。
- “AI 持续围绕红任务”依赖每轮 AI 按系统提示调用工具回报；点击任务会自动发一条切回指令启动该主线。
- “AI 自动识别挂账”由系统提示规则 + AI 调用 `taskbar_add` 完成（不是插件内置 NLP 解析器）；即使 AI 某轮漏挂，仍可手动新增。
- 不自动下单、不改生产阈值、不删除任务（完成只隐藏，可恢复）。
- 纯本地；`tasks.json` 仅记录任务标题与最近会话 id 用于本机跨会话同步，不外传。
