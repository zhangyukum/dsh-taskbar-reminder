// dsh-taskbar-reminder — 任务栏挂账 / 任务持续提醒插件（Host 端）
// 本地 JSON 持久化任务；AI 工具与底部任务栏 UI 共用同一套操作；红点任务逐个/依次/轮番推进；连续3次无进展自动暂停等用户意见。
import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs'
import { join, dirname, isAbsolute, resolve } from 'node:path'
import { homedir } from 'node:os'
import { fileURLToPath } from 'node:url'

export const name = 'dsh-taskbar-reminder'
export const inject = ['tools', 'webServer']

const PLUGIN_DIR = dirname(fileURLToPath(import.meta.url))
const VERSION = '1.0.5'
const MODES = ['one_by_one', 'sequential', 'round_robin']
const TYPES = ['command', 'requirement', 'mainline']
const TYPE_LABEL = { command: '命令', requirement: '要求', mainline: '主线' }
const MODE_LABEL = { one_by_one: '逐个', sequential: '依次', round_robin: '轮番' }

function dslToJsonSchema(dsl) {
  const properties = {}; const required = []
  for (const [k, v] of Object.entries(dsl || {})) {
    properties[k] = { type: (v && v.type) || 'string', description: (v && v.description) || '' }
    if (v && v.required) required.push(k)
  }
  const out = { type: 'object', properties, additionalProperties: false }
  if (required.length) out.required = required
  return out
}
function defineSimpleTool(o) {
  const tool = {
    name: o.name, description: o.description, parameters: dslToJsonSchema(o.parameters),
    output: { schema: o.output.schema, render: o.output.render },
    async execute(args, exec) { return o.execute(args, exec) },
  }
  return tool
}
function nowIso() { return new Date().toISOString() }
function fmtLocal(iso) {
  try {
    const d = new Date(iso)
    const p = (n) => String(n).padStart(2, '0')
    return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
  } catch { return '' }
}

export function createStore(dataDir, maxFail = 3) {
  const file = join(dataDir, 'tasks.json')
  const autoFile = join(dataDir, 'auto-config.json')
  const defaultAuto = () => ({ autoResume: false, autoResumeMin: 30, cooldownMin: 30 })
  function loadAuto() {
    try {
      const j = JSON.parse(readFileSync(autoFile, 'utf8'))
      return { autoResume: !!j.autoResume, autoResumeMin: Math.max(1, Number(j.autoResumeMin) || 30), cooldownMin: Math.max(1, Number(j.cooldownMin) || 30) }
    } catch { return defaultAuto() }
  }
  function saveAuto(a) {
    const c = { autoResume: !!a.autoResume, autoResumeMin: Math.max(1, Number(a.autoResumeMin) || 30), cooldownMin: Math.max(1, Number(a.cooldownMin) || 30) }
    try { writeFileSync(autoFile, JSON.stringify(c, null, 2), 'utf8') } catch {}
    return c
  }
  const empty = () => ({ version: 1, seq: 0, mode: 'one_by_one', activeTaskId: null, rrIndex: 0, tasks: [] })
  function load() {
    try {
      if (!existsSync(file)) { const s = empty(); save(s); return s }
      const s = JSON.parse(readFileSync(file, 'utf8'))
      if (!s || typeof s !== 'object') return empty()
      s.version = 1; s.seq = Number(s.seq) || 0; s.tasks = Array.isArray(s.tasks) ? s.tasks : []
      s.mode = MODES.includes(s.mode) ? s.mode : 'one_by_one'
      s.activeTaskId = s.activeTaskId || null; s.rrIndex = Number(s.rrIndex) || 0
      return s
    } catch { return empty() }
  }
  function save(s) {
    try {
      mkdirSync(dataDir, { recursive: true })
      const tmp = file + '.tmp'
      writeFileSync(tmp, JSON.stringify(s, null, 2), 'utf8')
      try { renameSync(tmp, file) } catch { writeFileSync(file, JSON.stringify(s, null, 2), 'utf8') }
    } catch {}
  }
  const sortedTasks = (s) => s.tasks.slice().sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)))
  const openRed = (s) => sortedTasks(s).filter((t) => t.status === 'open' && t.red)
  function pickRed(s, sid) {
    const q = openRed(s).filter((t) => !sid || !t.sessionId || t.sessionId === sid)
    if (!q.length) return null
    if (s.mode === 'round_robin') {
      const idx = ((s.rrIndex % q.length) + q.length) % q.length
      return q[idx]
    }
    const act = q.find((t) => t.id === s.activeTaskId)
    return act || q[0]
  }
  function addTask(s, a = {}) {
    const title = String(a.title || '').trim().slice(0, 240)
    if (!title) return { ok: false, error: '标题不能为空' }
    const type = TYPES.includes(a.type) ? a.type : 'requirement'
    s.seq += 1
    const t = {
      id: 't' + String(s.seq).padStart(4, '0'),
      title, type, sessionId: a.sessionId ? String(a.sessionId) : null,
      originSessionId: a.sessionId ? String(a.sessionId) : null,
      sessions: a.sessionId ? [String(a.sessionId)] : [],
      source: a.source === 'user' ? 'user' : 'ai',
      status: 'open', red: !!a.red, createdAt: nowIso(), updatedAt: nowIso(),
      attempts: 0, fails: 0, lastProgress: String(a.note || '').slice(0, 500),
      lastProgressAt: null, lastAutoRemindAt: null,
      doneAt: null, doneNote: '', pausedAt: null, pauseReason: '',
    }
    s.tasks.push(t)
    if (t.red && !s.activeTaskId) s.activeTaskId = t.id
    save(s)
    return { ok: true, task: t }
  }
  function updateTask(s, a = {}) {
    const t = s.tasks.find((x) => x.id === a.id)
    if (!t) return { ok: false, error: '任务不存在: ' + a.id }
    const action = String(a.action || '')
    const note = String(a.note || '').slice(0, 500)
    if (action === 'red' || action === 'unred') {
      t.red = action === 'red'
      if (t.red && t.status === 'open' && !s.activeTaskId) s.activeTaskId = t.id
    } else if (action === 'activate' || action === 'click') {
      if (t.status === 'done') return { ok: false, error: '任务已完成，可 reopen 后继续' }
      s.activeTaskId = t.id
      if (a.sessionId) {
        if (!t.sessionId) t.sessionId = String(a.sessionId)
        if (!Array.isArray(t.sessions)) t.sessions = []
        if (!t.sessions.includes(String(a.sessionId))) t.sessions.push(String(a.sessionId))
      }
      t.lastActivatedAt = nowIso()
    } else if (action === 'done') {
      t.status = 'done'; t.doneAt = nowIso(); t.red = false; t.fails = 0
      t.doneNote = note
      if (s.activeTaskId === t.id) {
        s.activeTaskId = null
        const n = pickRed(s, a.sessionId); if (n) s.activeTaskId = n.id
      }
    } else if (action === 'reopen') {
      t.status = 'open'; t.doneAt = null; t.doneNote = ''; t.pausedAt = null; t.pauseReason = ''
    } else if (action === 'progress') {
      if (t.status === 'paused') return { ok: false, error: '任务已暂停等用户意见，请先 reopen 或由用户确认' }
      t.attempts += 1; t.fails = 0; t.lastProgress = note; t.lastProgressAt = nowIso()
    } else if (action === 'blocked') {
      if (t.status === 'paused') return { ok: false, error: '任务已暂停等用户意见' }
      t.attempts += 1; t.fails += 1; t.lastProgress = note || t.lastProgress; t.lastBlockedAt = nowIso()
      if (t.fails >= maxFail) {
        t.status = 'paused'; t.pausedAt = nowIso(); t.pauseReason = `连续${maxFail}次无进展，暂停等用户意见`
        if (s.activeTaskId === t.id) s.activeTaskId = null
        const n = pickRed(s, a.sessionId); if (n) s.activeTaskId = n.id
      }
    } else if (action === 'update') {
      if (a.title !== undefined && String(a.title).trim()) t.title = String(a.title).trim().slice(0, 240)
      if (a.type && TYPES.includes(a.type)) t.type = a.type
      if (note) t.note = note
    } else if (action === 'bind_session') {
      if (a.sessionId) t.sessionId = String(a.sessionId)
    } else if (action === 'handoff') {
      // 同一任务同步挂到新对话：不复制任务、不丢原记录；新会话接管当前推进
      if (!a.sessionId) return { ok: false, error: 'handoff 需要 sessionId' }
      const sid = String(a.sessionId)
      if (!Array.isArray(t.sessions)) t.sessions = []
      if (!t.sessions.includes(sid)) t.sessions.push(sid)
      t.sessionId = sid
      t.lastHandoffAt = nowIso()
      if (t.status === 'open' && t.red) s.activeTaskId = t.id
    } else if (action === 'advance_rr') {
      s.rrIndex = (Number(s.rrIndex) || 0) + 1
    } else if (action === 'auto_remind') {
      if (t.status !== 'open' || !t.red) return { ok: false, error: '仅对未完成标红任务自动续推' }
      const cdMin = Math.max(1, Number(a.cooldownMin || 30))
      const last = t.lastAutoRemindAt ? Date.parse(t.lastAutoRemindAt) : 0
      if (last && Date.now() - last < cdMin * 60000) return { ok: false, error: `冷却中：同一任务每 ${cdMin} 分钟最多自动提醒一次`, cooldown: true }
      t.lastAutoRemindAt = nowIso()
    } else {
      return { ok: false, error: '未知 action: ' + action }
    }
    t.updatedAt = nowIso()
    save(s)
    let next = null
    if (action === 'blocked' && t.status === 'paused') next = pickRed(s, a.sessionId)
    return { ok: true, task: t, next }
  }
  function redAll(s, red, sid) {
    for (const t of s.tasks) {
      if (t.status !== 'open') continue
      if (sid && !(t.sessionId === sid || (Array.isArray(t.sessions) && t.sessions.includes(sid)))) continue
      t.red = !!red
    }
    if (red && !s.activeTaskId) { const n = pickRed(s, sid); if (n) s.activeTaskId = n.id }
    if (!red) s.activeTaskId = null
    save(s)
    return { ok: true }
  }
  function setMode(s, mode) {
    if (!MODES.includes(mode)) return { ok: false, error: 'mode 只能是 one_by_one|sequential|round_robin' }
    s.mode = mode; save(s); return { ok: true, mode }
  }
  function click(s, a = {}) {
    const r = updateTask(s, { id: a.id, action: 'click', sessionId: a.sessionId })
    if (r.ok && s.mode === 'round_robin') { s.rrIndex = (Number(s.rrIndex) || 0) + 1; save(s) }
    return r
  }
  function nextTask(s, sid) {
    const t = pickRed(s, sid)
    if (t) { s.activeTaskId = t.id; save(s) }
    return t
  }
  function publicState(s) {
    return { version: 1, mode: s.mode, modeLabel: MODE_LABEL[s.mode], maxFail, activeTaskId: s.activeTaskId, tasks: sortedTasks(s), auto: loadAuto(), updatedAt: nowIso() }
  }
  return { file, load, save, sortedTasks, openRed, pickRed, addTask, updateTask, redAll, setMode, click, nextTask, publicState, loadAuto, saveAuto }
}

export function apply(ctx, config = {}) {
  const dataDirRaw = (config && config.dataDir) ? String(config.dataDir) : (process.env.DSH_TASKBAR_DIR || join(homedir(), '.dsh', 'taskbar-reminder'))
  const dataDir = isAbsolute(dataDirRaw) ? dataDirRaw : resolve(process.cwd(), dataDirRaw)
  try { mkdirSync(dataDir, { recursive: true }) } catch {}
  const maxFail = Math.max(1, Number((config && config.maxFail) || 3))
  const store = createStore(dataDir, maxFail)
  const heartbeat = join(dataDir, '_plugin_heartbeat.log')
  try { writeFileSync(heartbeat, `${nowIso()} APPLY dataDir=${dataDir} version=${VERSION}\n`, 'utf8') } catch {}

  const out = { schema: { type: 'object', properties: { result: { type: 'string' } }, required: ['result'], additionalProperties: false }, render: (_a, v) => [{ type: 'text', text: v.result }] }
  const sidOf = (args, exec) => (args && args.sessionId) || (exec && (exec.sessionId || (exec.session && exec.session.id) || (exec.agent && exec.agent.id))) || null

  // system prompt guidance: automatic task registration + red queue behavior
  try {
    const sp = ctx.get ? ctx.get('systemPrompt') : ctx.systemPrompt
    if (sp && typeof sp.section === 'function') {
      sp.section({
        name: 'taskbar-reminder', order: 49, title: '任务栏挂账（dsh-taskbar-reminder）',
        text: '任务栏挂账规则：①用户发出新的命令/要求/任务主线时，立即调用 taskbar_add 自动挂账（type=command|requirement|mainline；简述标题；如与当前对话相关可传 sessionId）。②推进任务时用 taskbar_update(action="progress", note=可验证进展) 报告进展；受阻且本轮无进展时用 action="blocked"（连续3次无进展任务会自动 paused 等用户意见并跳到下一个标红任务）；任务完成用 action="done"（完成后隐藏，不删除）；需要恢复用 action="reopen"。③「标红优先」只在当前会话内生效：只处理属于当前会话或全局（无 sessionId）的标红任务；属于其他会话的标红任务一律不在本会话执行，不得改做别会话主线。默认模式 one_by_one（逐个，只做一个直到完成/暂停）；用 taskbar_next 取下一个本会话/全局的标红任务（taskbar_next 自动按当前会话过滤）；每完成/受阻后按模式继续下一个。④不要重复做已完成任务的工作；开始前先 taskbar_list(scope="current") 查看本会话已有任务与最近进展；不要用 scope="all"/show_all 把别会话任务拉进本会话执行。⑤任务栏增删改只用这组工具，不改阈值、不自动下单、不删除任务记录。',
      })
    }
  } catch {}

  if (ctx && ctx.tools && typeof ctx.tools.register === 'function') {
    ctx.tools.register(defineSimpleTool({
      name: 'taskbar_add',
      description: '自动挂账一条命令/要求/任务主线到任务栏。标题必填；type=command|requirement|mainline；red=true 表示标红；sessionId 可选（缺省取当前会话）。',
      parameters: { title: { type: 'string', description: '任务标题（必填）', required: true }, type: { type: 'string', description: 'command|requirement|mainline' }, note: { type: 'string', description: '补充说明' }, red: { type: 'boolean', description: '是否标红' }, sessionId: { type: 'string', description: '所属会话 id（可选）' } },
      output: out,
      async execute(args = {}, exec = {}) {
        const s = store.load()
        const r = store.addTask(s, { ...args, sessionId: sidOf(args, exec), source: args.source || 'ai' })
        return { result: r.ok ? `已挂账 ${r.task.id}「${r.task.title}」[${TYPE_LABEL[r.task.type]}] ${r.task.red ? '●标红' : ''}` : '挂账失败: ' + r.error }
      },
    }))
    ctx.tools.register(defineSimpleTool({
      name: 'taskbar_list',
      description: '列出任务栏任务（默认全部未完成，按发出时间升序；scope=current 只看当前会话/全局任务；includeDone=true 附已完成；show_all=true 含所有会话）。',
      parameters: { scope: { type: 'string', description: 'current|all' }, includeDone: { type: 'boolean' }, sessionId: { type: 'string' } },
      output: out,
      async execute(args = {}, exec = {}) {
        const s = store.load(); const sid = sidOf(args, exec)
        const scope = args.scope === 'all' || args.show_all === true ? 'all' : 'current'
        let list = store.sortedTasks(s)
        if (scope === 'current') list = list.filter((t) => !t.sessionId || t.sessionId === sid)
        if (!args.includeDone) list = list.filter((t) => t.status !== 'done')
        const ownRedCount = store.openRed(s).filter((t) => !t.sessionId || t.sessionId === sid).length
        const lines = [`任务栏 ｜ 模式=${MODE_LABEL[s.mode]} ｜ 标红${ownRedCount}（本会话）/ 总${store.openRed(s).length} ｜ 当前=${s.activeTaskId || '-'} ｜ 未完成${list.filter(t => t.status !== 'done').length}`]
        for (const t of list) {
          lines.push(`${t.status === 'done' ? '✓' : (t.red ? '●' : '○')} ${t.id} [${TYPE_LABEL[t.type]}] ${t.title} ｜ ${t.status}${t.status === 'paused' ? '(等您意见)' : ''}${t.fails ? ' 失败' + t.fails + '/' + maxFail : ''}${t.lastProgress ? ' ｜ 进展:' + t.lastProgress.slice(0, 80) : ''} ｜ ${fmtLocal(t.createdAt)}`)
        }
        return { result: lines.join('\n') }
      },
    }))
    ctx.tools.register(defineSimpleTool({
      name: 'taskbar_update',
      description: '更新任务：action=done|reopen|red|unred|progress|blocked|update|activate；progress/blocked 可带 note；blocked 连续 3 次无进展自动暂停并跳下一个红任务。',
      parameters: { id: { type: 'string', description: '任务 id（如 t0001）', required: true }, action: { type: 'string', description: 'done|reopen|red|unred|progress|blocked|update|activate', required: true }, note: { type: 'string' }, title: { type: 'string' }, type: { type: 'string' }, sessionId: { type: 'string' } },
      output: out,
      async execute(args = {}, exec = {}) {
        const s = store.load()
        const r = store.updateTask(s, { ...args, sessionId: sidOf(args, exec) })
        if (!r.ok) return { result: '更新失败: ' + r.error }
        const t = r.task
        let msg = `${t.id} 已 ${args.action} ｜ 状态=${t.status} 标红=${t.red ? '●' : '○'} 失败=${t.fails}/${maxFail}`
        if (args.action === 'progress') msg += '（失败计数已清零）'
        if (t.status === 'paused') msg += ` ｜ ⚠已暂停等用户意见：${t.pauseReason}`
        if (r.next) msg += ` ｜ 下一个红任务=${r.next.id}「${r.next.title}」`
        return { result: msg }
      },
    }))
    ctx.tools.register(defineSimpleTool({
      name: 'taskbar_mode',
      description: '设置标红任务推进模式：one_by_one（逐个，默认）|sequential（依次）|round_robin（轮番）。',
      parameters: { mode: { type: 'string', description: 'one_by_one|sequential|round_robin', required: true } },
      output: out,
      async execute(args = {}) { const s = store.load(); const r = store.setMode(s, args.mode); return { result: r.ok ? '模式已设为 ' + MODE_LABEL[r.mode] : '设置失败: ' + r.error } },
    }))
    ctx.tools.register(defineSimpleTool({
      name: 'taskbar_red_all',
      description: '把全部未完成任务标红（red=true）或取消全部标红（red=false）。',
      parameters: { red: { type: 'boolean', description: 'true=全部标红，false=全部取消' } },
      output: out,
      async execute(args = {}, exec = {}) { const s = store.load(); store.redAll(s, args.red !== false, sidOf(args, exec)); return { result: args.red === false ? '已取消全部标红' : '已全部标红' } },
    }))
    ctx.tools.register(defineSimpleTool({
      name: 'taskbar_next',
      description: '取下一个应做的标红任务（按当前模式：逐个/依次/轮番），只返回当前会话或全局（无 sessionId）的红任务，绝不返回其他会话的红任务；返回任务详情与推进提示。',
      parameters: { sessionId: { type: 'string', description: '当前会话 id（可省略，自动取）' } },
      output: out,
      async execute(args = {}, exec = {}) {
        const s = store.load(); const t = store.nextTask(s, sidOf(args, exec))
        if (!t) return { result: '当前没有未完成的标红任务' }
        return { result: `下一个红任务 ${t.id}「${t.title}」｜模式=${MODE_LABEL[s.mode]}｜失败=${t.fails}/${maxFail}｜进展=${t.lastProgress || '无'}｜完成后调用 taskbar_update(id="${t.id}", action="done")；无进展用 action="blocked"` }
      },
    }))
    try { writeFileSync(heartbeat, `${nowIso()} OK 6 tools registered\n`, 'utf8', { flag: 'a' }) } catch {}
  }

  // HTTP route for the Web dock UI
  try {
    const wss = ctx.get ? ctx.get('webServer') : ctx.webServer
    if (wss && typeof wss.register === 'function') {
      const send = (res, code, obj) => {
        const body = JSON.stringify(obj)
        res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'content-length': Buffer.byteLength(body) })
        res.end(body)
      }
      const readBody = (req) => new Promise((resolveBody) => {
        let buf = ''
        req.on('data', (c) => { buf += c; if (buf.length > 200000) buf = buf.slice(0, 200000) })
        req.on('end', () => { try { resolveBody(buf ? JSON.parse(buf) : {}) } catch { resolveBody({}) } })
        req.on('error', () => resolveBody({}))
      })
      const dispose = wss.register({
        kind: 'exact', path: '/dsh-taskbar-reminder/api',
        handler: async (req, res) => {
          try {
            const u = new URL(req.url || '/', 'http://localhost')
            if (req.method === 'GET') {
              const s = store.load()
              return send(res, 200, { ok: true, state: store.publicState(s), activeTaskId: s.activeTaskId, mode: s.mode, maxFail })
            }
            if (req.method !== 'POST') return send(res, 405, { ok: false, error: 'method not allowed' })
            const body = await readBody(req)
            const action = String(body.action || '')
            const s = store.load()
            let r
            if (action === 'add') r = store.addTask(s, { title: body.title, type: body.type, red: body.red, note: body.note, sessionId: body.sessionId, source: 'user' })
            else if (action === 'update') r = store.updateTask(s, { id: body.id, action: body.sub || body.op || body.updateAction || 'progress', note: body.note, title: body.title, type: body.type, sessionId: body.sessionId })
            else if (action === 'done' || action === 'reopen' || action === 'red' || action === 'unred' || action === 'progress' || action === 'blocked' || action === 'activate') r = store.updateTask(s, { id: body.id, action, note: body.note, sessionId: body.sessionId })
            else if (action === 'click') r = store.click(s, { id: body.id, sessionId: body.sessionId })
            else if (action === 'handoff') r = store.updateTask(s, { id: body.id, action: 'handoff', sessionId: body.sessionId })
            else if (action === 'red_all') { r = store.redAll(s, !!body.red, body.sessionId) }
            else if (action === 'mode') { r = store.setMode(s, String(body.mode || '')) }
            else if (action === 'next') { const t = store.nextTask(s); r = t ? { ok: true, task: t } : { ok: false, error: '没有未完成标红任务' } }
            else if (action === 'auto_remind') { r = store.updateTask(s, { id: body.id, action: 'auto_remind', cooldownMin: store.loadAuto().cooldownMin, sessionId: body.sessionId }) }
            else if (action === 'auto_config') {
              const cur = store.loadAuto()
              const nx = store.saveAuto({
                autoResume: body.autoResume !== undefined ? body.autoResume : cur.autoResume,
                autoResumeMin: body.autoResumeMin !== undefined ? body.autoResumeMin : cur.autoResumeMin,
                cooldownMin: body.cooldownMin !== undefined ? body.cooldownMin : cur.cooldownMin,
              })
              r = { ok: true, auto: nx }
            }
            else r = { ok: false, error: 'unknown action: ' + action }
            return send(res, 200, { ok: !!r.ok, error: r.error || null, task: r.task || null, next: r.next || null, state: store.publicState(store.load()) })
          } catch (e) {
            return send(res, 500, { ok: false, error: String(e && e.message || e) })
          }
        },
      })
      try { writeFileSync(heartbeat, `${nowIso()} OK route /dsh-taskbar-reminder/api registered\n`, 'utf8', { flag: 'a' }) } catch {}
      try { if (typeof ctx.effect === 'function') ctx.effect(() => dispose) } catch {}
    }
  } catch (e) { try { writeFileSync(heartbeat, `${nowIso()} ROUTE_ERR ${e && e.message}\n`, 'utf8', { flag: 'a' }) } catch {} }
  try { writeFileSync(heartbeat, `${nowIso()} OK apply done\n`, 'utf8', { flag: 'a' }) } catch {}
}

export default { name, inject, apply }
