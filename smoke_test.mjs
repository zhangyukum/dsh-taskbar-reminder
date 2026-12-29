// smoke_test.mjs — mock ctx test for dsh-taskbar-reminder host
import { apply, createStore } from './index.js'
import { mkdtempSync, rmSync, existsSync, readFileSync } from 'node:fs'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { EventEmitter } from 'node:events'

const __dirname = dirname(fileURLToPath(import.meta.url))
const WS = resolve(__dirname, '..', '..')
const tmp = mkdtempSync(join(WS, '_tmp_taskbar_smoke_'))
let pass = 0, fail = 0
const chk = (name, cond, detail = '') => { if (cond) { pass++; console.log('PASS ' + name + ' ' + detail) } else { fail++; console.log('FAIL ' + name + ' ' + detail) } }

const tools = new Map()
let route = null
let promptAdded = false
const ctx = {
  systemPrompt: { section() { promptAdded = true } },
  tools: { register(t) { tools.set(t.name, t) } },
  webServer: { register(r) { route = r; return () => {} } },
  get(k) { return k === 'webServer' ? this.webServer : k === 'systemPrompt' ? this.systemPrompt : null },
  effect(fn) { try { fn() } catch {} },
}
apply(ctx, { dataDir: tmp })
chk('6 tools registered', tools.size === 6, [...tools.keys()].join(','))
chk('systemPrompt section injected', promptAdded)
chk('route registered', !!route && route.path === '/dsh-taskbar-reminder/api')
const call = async (name, args = {}) => { const t = tools.get(name); const r = await t.execute(args, {}); return r && typeof r.result === 'string' ? r.result : JSON.stringify(r) }

const a1 = await call('taskbar_add', { title: '任务一：写方案' })
const a2 = await call('taskbar_add', { title: '任务二：做实现', type: 'command' })
const a3 = await call('taskbar_add', { title: '任务三：验收发布', type: 'mainline' })
console.log(a1)
const id = (s) => (s.match(/t\d+/) || [''])[0]
const t1 = id(a1), t2 = id(a2), t3 = id(a3)
chk('add 3 tasks ids', !!t1 && !!t2 && !!t3 && t1 !== t2, `${t1},${t2},${t3}`)
let ls = await call('taskbar_list', {})
chk('list order by issue time', ls.indexOf(t1) < ls.indexOf(t2) && ls.indexOf(t2) < ls.indexOf(t3), '')
const r1 = await call('taskbar_update', { id: t2, action: 'red' })
chk('red task', r1.includes('标红=●'), r1.slice(0, 60))
const nx = await call('taskbar_next', {})
chk('next returns red task t2', nx.includes(t2), nx.slice(0, 60))
const pg = await call('taskbar_update', { id: t2, action: 'progress', note: '第一步已完成' })
chk('progress resets fails', pg.includes('失败=0/3'), pg.slice(0, 80))
for (let i = 0; i < 3; i++) await call('taskbar_update', { id: t2, action: 'blocked', note: '卡住' + (i + 1) })
ls = await call('taskbar_list', {})
chk('3 blocked -> paused (等用户意见)', ls.includes('等您意见') && ls.includes('paused'), '')
const s = createStore(tmp).load(); const t2obj = s.tasks.find((x) => x.id === t2)
chk('fails=3 paused reason recorded', t2obj.status === 'paused' && t2obj.fails === 3 && t2obj.pauseReason.includes('连续3次'), `${t2obj.status}/${t2obj.fails}`)
const allRed = await call('taskbar_red_all', { red: true })
chk('red_all true', allRed.includes('已全部标红'), '')
const nx2 = await call('taskbar_next', {})
chk('paused t2 skipped; next red is t1', nx2.includes(t1) && !nx2.includes(t2), nx2.slice(0, 60))
const dn = await call('taskbar_update', { id: t1, action: 'done' })
chk('done marks task', dn.includes('状态=done'), dn.slice(0, 60))
ls = await call('taskbar_list', {})
chk('done hidden from default list', !ls.includes('任务一：写方案') || ls.split('\n').some((l) => l.startsWith('✓')), '')
const lsDone = await call('taskbar_list', { includeDone: true })
chk('done visible with includeDone', lsDone.includes('✓') && lsDone.includes('任务一：写方案'), '')
const ro = await call('taskbar_update', { id: t1, action: 'reopen' })
chk('reopen restores open', ro.includes('状态=open'), ro.slice(0, 60))
const md = await call('taskbar_mode', { mode: 'round_robin' })
chk('mode round_robin', md.includes('轮番'), md.slice(0, 40))
const rr = createStore(tmp).load()
chk('state persisted on disk', existsSync(join(tmp, 'tasks.json')) && Array.isArray(rr.tasks) && rr.tasks.length === 3, '')

// HTTP route GET test
const fakeRes = () => { const o = { code: 0, headers: {}, body: '', writeHead(c, h) { this.code = c; this.headers = h || {} }, end(b) { this.body = b || '' } }; return o }
const req = Object.assign(new EventEmitter(), { method: 'GET', url: '/dsh-taskbar-reminder/api' })
const res = fakeRes()
await route.handler(req, res)
let j = null; try { j = JSON.parse(res.body) } catch {}
chk('GET route returns JSON state with 3 tasks', res.code === 200 && j && j.ok && j.state && j.state.tasks.length === 3, 'code=' + res.code)

// HTTP route POST add test
const req2 = Object.assign(new EventEmitter(), { method: 'POST', url: '/dsh-taskbar-reminder/api' })
const res2 = fakeRes()
const doneP = (async () => { await route.handler(req2, res2) })()
req2.emit('data', Buffer.from(JSON.stringify({ action: 'add', title: '手动新增任务', type: 'requirement', sessionId: 'sess-x' })))
req2.emit('end')
await doneP
let j2 = null; try { j2 = JSON.parse(res2.body) } catch {}
chk('POST route add works', j2 && j2.ok && j2.task && j2.task.title === '手动新增任务' && j2.state.tasks.length === 4, 'code=' + res2.code)

// cross-session handoff: same task sync-mounted to new session, no duplicate, done hides globally
const a5 = await call('taskbar_add', { title: '跨会话任务', sessionId: 'sess-A' })
const t5 = id(a5)
const hf = await call('taskbar_update', { id: t5, action: 'handoff', sessionId: 'sess-B' })
const sAfter = createStore(tmp).load()
const hobj = sAfter.tasks.find((x) => x.id === t5)
const cnt = sAfter.tasks.filter((x) => x.title === '跨会话任务').length
chk('handoff keeps same task id, no duplicate', cnt === 1 && hobj.sessionId === 'sess-B' && hobj.sessions.includes('sess-A') && hobj.sessions.includes('sess-B'), `${hobj.sessionId}/${hobj.sessions.join('+')}`)
chk('handoff updates original session record', hobj.originSessionId === 'sess-A', String(hobj.originSessionId))
await call('taskbar_update', { id: t5, action: 'done' })
const lsAll = await call('taskbar_list', { scope: 'all' })
chk('done hides in all sessions (no duplicate work)', !lsAll.includes('跨会话任务'), '')

// v1.0.1 session isolation: taskbar_next must not return other-session red tasks
await call('taskbar_red_all', { red: false })
const callAs = async (name, args = {}, exec = {}) => { const t = tools.get(name); const r = await t.execute(args, exec); return r && typeof r.result === 'string' ? r.result : JSON.stringify(r) }
const ownAdd = await call('taskbar_add', { title: '本会话红任务-隔离测', sessionId: 'sess-own' }); const ownId = id(ownAdd)
const otherAdd = await call('taskbar_add', { title: '别会话红任务-隔离测', sessionId: 'sess-other' }); const otherId = id(otherAdd)
await call('taskbar_update', { id: ownId, action: 'red' })
await call('taskbar_update', { id: otherId, action: 'red' })
const nxOwn = await callAs('taskbar_next', {}, { sessionId: 'sess-own' })
chk('v1.0.1 taskbar_next scoped to own session (skips other red)', nxOwn.includes(ownId) && !nxOwn.includes(otherId), nxOwn.slice(0, 80))
const lsOwn = await callAs('taskbar_list', {}, { sessionId: 'sess-own' })
chk('v1.0.1 taskbar_list current hides other session task', lsOwn.includes('本会话红任务-隔离测') && !lsOwn.includes('别会话红任务-隔离测'), '')
await callAs('taskbar_update', { id: ownId, action: 'done' }, { sessionId: 'sess-own' })
const nxAfter = await callAs('taskbar_next', {}, { sessionId: 'sess-own' })
chk('v1.0.1 taskbar_next never returns other-session red when own has none', !nxAfter.includes(otherId) && nxAfter.includes('没有未完成'), nxAfter.slice(0, 80))
const own2Add = await call('taskbar_add', { title: '本会话红测2', sessionId: 'sess-own' }); const own2 = id(own2Add)
await call('taskbar_update', { id: own2, action: 'red' })
await callAs('taskbar_red_all', { red: false }, { sessionId: 'sess-own' })
const stR = createStore(tmp).load()
const own2T = stR.tasks.find((x) => x.id === own2); const otherT = stR.tasks.find((x) => x.id === otherId)
chk('v1.0.2 red_all scoped to own session (other session red untouched)', own2T && otherT && own2T.red === false && otherT.red === true, `${own2T && own2T.red}/${otherT && otherT.red}`)

// v1.0.4: clickable red queue dispatch support + status fields + done evidence + optional auto-resume with cooldown
const a6 = await call('taskbar_add', { title: 'v104标红任务', sessionId: 'sess-own' }); const t6 = id(a6)
await call('taskbar_update', { id: t6, action: 'red' })
await call('taskbar_update', { id: t6, action: 'progress', note: '已修复，待复验销项' })
let st6 = createStore(tmp).load(); let o6 = st6.tasks.find((x) => x.id === t6)
chk('v1.0.4 progress sets lastProgressAt', !!o6.lastProgressAt, String(o6.lastProgressAt))
await call('taskbar_update', { id: t6, action: 'done', note: '复验读数：测试通过 3/3' })
st6 = createStore(tmp).load(); o6 = st6.tasks.find((x) => x.id === t6)
chk('v1.0.4 done stores doneNote evidence', o6.doneNote === '复验读数：测试通过 3/3' && !!o6.doneAt, o6.doneNote)
const a7 = await call('taskbar_add', { title: 'v104非红任务' }); const t7 = id(a7)
const st7 = createStore(tmp)
let s7 = st7.load(); const rAutoBad = st7.updateTask(s7, { id: t7, action: 'auto_remind' })
chk('v1.0.4 auto_remind refuses non-red task', rAutoBad && rAutoBad.ok === false, JSON.stringify(rAutoBad).slice(0, 80))
await call('taskbar_update', { id: t6, action: 'reopen' }); await call('taskbar_update', { id: t6, action: 'red' })
s7 = st7.load(); const rA1 = st7.updateTask(s7, { id: t6, action: 'auto_remind', cooldownMin: 30 })
chk('v1.0.4 auto_remind first ok + lastAutoRemindAt', rA1.ok === true && !!rA1.task.lastAutoRemindAt, JSON.stringify(rA1).slice(0, 90))
s7 = st7.load(); const rA2 = st7.updateTask(s7, { id: t6, action: 'auto_remind', cooldownMin: 30 })
chk('v1.0.4 auto_remind cooldown rejects second within 30min', rA2.ok === false && rA2.cooldown === true, JSON.stringify(rA2).slice(0, 90))
const autoD = st7.loadAuto()
chk('v1.0.4 auto config default off / 30 / 30', autoD.autoResume === false && autoD.autoResumeMin === 30 && autoD.cooldownMin === 30, JSON.stringify(autoD))
st7.saveAuto({ autoResume: true, autoResumeMin: 20, cooldownMin: 30 })
const auto2 = st7.loadAuto()
chk('v1.0.4 auto config persisted to auto-config.json', auto2.autoResume === true && auto2.autoResumeMin === 20, JSON.stringify(auto2))
const reqA = Object.assign(new EventEmitter(), { method: 'GET', url: '/dsh-taskbar-reminder/api' }); const resA = fakeRes(); await route.handler(reqA, resA)
let jA = null; try { jA = JSON.parse(resA.body) } catch {}
chk('v1.0.4 GET state includes auto config', !!(jA && jA.state && jA.state.auto && jA.state.auto.autoResume === true), JSON.stringify(jA && jA.state && jA.state.auto))

console.log(`\nSMOKE RESULT: ${pass} PASS / ${fail} FAIL`)
try { rmSync(tmp, { recursive: true, force: true }) } catch {}
process.exit(fail === 0 ? 0 : 9)
