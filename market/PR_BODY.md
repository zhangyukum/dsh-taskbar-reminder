## Add plugin: dsh-taskbar-reminder

**Repo:** https://github.com/zhangyukum/dsh-taskbar-reminder
**Release:** https://github.com/zhangyukum/dsh-taskbar-reminder/releases/tag/v1.0.0
**Category:** workflow

### 简介
**任务栏挂账 · 任务持续提醒**：坚决杜绝 AI 跑偏、忘记任务和指令，每个对话底部常驻任务条，AI 自动挂账未完成的命令/要求/主线，完成打钩隐藏、没做完一直挂着；红点任务逐个攻坚，连续 3 次无进展自动暂停等您意见；点击任务切回主线，跨会话同步同一任务、完成全局隐藏，新旧对话绝不重复干活。

### 功能
- 底部 `conversation.composer.dock` 常驻任务栏（与内置条目共存，不替换宿主）
- AI 自动挂账（`taskbar_add`）+ 手动新增；默认只显示本对话，可一键切“全部”
- 未完成按发出时间排序；完成打钩 ✓ 隐藏，“已完成 N”展开回看 + `↺` 恢复
- 红点标红 / 全部标红 / 取消全部标红；三种推进模式：逐个（默认）/ 依次 / 轮番
- 连续 3 次无进展（`blocked`）自动暂停“等您意见”并跳到下一个红任务；`progress` 清零失败计数
- 点击任务向所在会话发送切回指令并跳转；原会话不可用时 `handoff` 让当前新对话接管同一任务（不复制、不丢原记录）
- 跨会话同步：`originSessionId` / `sessionId` / `sessions[]`；任一处完成后所有对话同步隐藏
- 6 个工具：`taskbar_add`、`taskbar_list`、`taskbar_update`、`taskbar_mode`、`taskbar_red_all`、`taskbar_next`

### 安全与隐私
- 纯本地：无网络请求、无遥测、无账号、无密钥
- 数据目录默认 `~/.dsh/taskbar-reminder`（可配 `dataDir` / `DSH_TASKBAR_DIR`），首次自动生成空任务表
- 不自动下单、不改生产阈值、不删除任务（完成只隐藏，可恢复）
- 代码 MIT；不含任何个人数据、本机路径、会话内容

### 兼容
- DSH `>=0.4.0-rc.1 <0.5.0-0`，已在 0.4.0-rc.1（Windows）真实页面闭环验证 + mock 冒烟 23 PASS / 0 FAIL

### Checklist
- [x] package.json has `dsh.bundle.patch` + `dsh.client`
- [x] `npm pack --dry-run` clean
- [x] README + LICENSE + CHANGELOG + preview image + bitmap icon
- [x] Local smoke test passed (23/23)
