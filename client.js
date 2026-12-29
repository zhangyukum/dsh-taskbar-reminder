// dsh-taskbar-reminder — 任务栏挂账 / 任务持续提醒插件（Client 端：每个对话底部常驻条）
window.__ModuleLoader__.load({
  id: 'dsh-taskbar-reminder',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useState, useEffect, useRef, useCallback } = React

    function apiUrl() {
      try {
        const u = new URL('dsh-taskbar-reminder/api', document.baseURI)
        return u.pathname + u.search
      } catch { return '/dsh-taskbar-reminder/api' }
    }
    async function apiGet() {
      const r = await fetch(apiUrl(), { cache: 'no-store', credentials: 'same-origin' })
      if (!r.ok) throw new Error('HTTP ' + r.status)
      return r.json()
    }
    async function apiPost(body) {
      const r = await fetch(apiUrl(), { method: 'POST', cache: 'no-store', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
      if (!r.ok) throw new Error('HTTP ' + r.status)
      return r.json()
    }
    const CSS = `
div:has(> div > div > .dtr-wrap){flex-wrap:wrap !important;}
.dtr-wrap{width:100%;flex:0 0 100%;min-width:0;box-sizing:border-box;padding:7px 12px 9px;font-size:12px;line-height:1.45;color:#374151;position:relative;z-index:30;isolation:isolate;background:#eef0f3;border:1px solid #dadde2;border-radius:10px;}
.dtr-head{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:3px;}
.dtr-title{font-weight:600;color:#111827;}
.dtr-btn{border:1px solid #d1d5db;background:#ffffff;color:#374151;border-radius:7px;padding:1px 8px;font-size:11px;cursor:pointer;line-height:1.5;}
.dtr-btn:hover{border-color:#f59e0b;color:#b45309;}
.dtr-btn.on{border-color:#f59e0b;color:#b45309;background:#fffbeb;}
.dtr-select{border:1px solid #d1d5db;background:#ffffff;color:#374151;border-radius:7px;padding:1px 4px;font-size:11px;}
.dtr-list{display:flex;flex-direction:column;gap:2px;max-height:132px;overflow:auto;}
.dtr-item{display:flex;align-items:center;gap:5px;padding:1px 0;min-width:0;}
.dtr-dot{border:none;background:transparent;cursor:pointer;padding:0 1px;font-size:13px;line-height:1;color:#9ca3af;}
.dtr-dot.red{color:#ef4444;}
.dtr-check{border:none;background:transparent;cursor:pointer;padding:0 1px;font-size:12px;line-height:1;color:#16a34a;}
.dtr-name{border:none;background:transparent;color:inherit;cursor:pointer;padding:0;font-size:12px;text-align:left;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:46vw;}
.dtr-name:hover{color:#b45309;text-decoration:underline;}
.dtr-name.active{color:#b45309;font-weight:600;}
.dtr-meta{font-size:10px;color:#6b7280;white-space:nowrap;}
.dtr-badge{font-size:10px;border-radius:4px;padding:0 5px;background:#fee2e2;color:#b91c1c;}
.dtr-btn.dtr-redgo{background:#fee2e2;color:#b91c1c;border-color:#fca5a5;font-weight:600;}
.dtr-btn.dtr-redgo:hover{background:#fecaca;color:#991b1b;border-color:#f87171;}
.dtr-badge.dtr-blue{background:#dbeafe;color:#1d4ed8;}
.dtr-done .dtr-name{text-decoration:line-through;opacity:.6;}
.dtr-add{display:flex;gap:4px;align-items:center;margin-top:4px;}
.dtr-add input{flex:1;min-width:90px;background:#ffffff;border:1px solid #d1d5db;color:#111827;border-radius:7px;padding:3px 8px;font-size:11px;}
.dtr-msg{font-size:10px;color:#b45309;margin-left:6px;}
.dtr-empty{color:#6b7280;font-size:11px;}
.dtr-wrap.dtr-embedded{background:transparent;border:none;border-radius:0;box-shadow:none;padding:0;flex:none;width:auto;}
`
    async function promptSession(ctx, sessionId, text) {
      if (!ctx || typeof ctx.get !== 'function') return { ok: false, error: 'ctx 不可用（嵌入组件缺少 _ctx）' }
      const sessions = ctx.get ? ctx.get('sessions') : null
      if (!sessions || typeof sessions.retain !== 'function') return { ok: false, error: 'sessions 服务不可用' }
      let ref = null
      try {
        ref = sessions.retain(sessionId, { source: 'controllerOperation' })
        const binding = await ref.ready
        const res = await binding.session.prompt([{ type: 'text', text }], 'queue')
        return res && res.ok ? { ok: true } : { ok: false, error: (res && res.error && res.error.message) || '宿主未确认' }
      } catch (e) { return { ok: false, error: String(e && e.message || e) } }
      finally { try { if (ref) ref.release() } catch {} }
    }

    let sharedCtx = null
    function TaskbarDock(props) {
      const ctx = props._ctx || sharedCtx
      const sessionId = props.sessionId
      const [data, setData] = useState(null)
      const [showDone, setShowDone] = useState(false)
      const [draft, setDraft] = useState('')
      const [msg, setMsg] = useState('')
      const [busy, setBusy] = useState(false)
      const alive = useRef(true)
      const msgTimer = useRef(null)
      const autoBusy = useRef({})
      const flash = useCallback((s) => { setMsg(s); clearTimeout(msgTimer.current); msgTimer.current = setTimeout(() => { if (alive.current) setMsg('') }, 4000) }, [])
      const reload = useCallback(async () => {
        try { const r = await apiGet(); if (alive.current && r && r.ok) setData(r) } catch (e) { if (alive.current) flash('任务栏连接失败: ' + (e.message || e)) }
      }, [flash])
      useEffect(() => {
        alive.current = true; reload()
        const tm = setInterval(reload, 2500)
        return () => { alive.current = false; clearInterval(tm); clearTimeout(msgTimer.current) }
      }, [reload])
      const post = useCallback(async (body) => {
        setBusy(true)
        try { const r = await apiPost(body); if (r && r.state) setData({ ok: true, state: r.state }); if (!r.ok) flash(r.error || '操作失败'); return r }
        catch (e) { flash('操作失败: ' + (e.message || e)); return { ok: false } }
        finally { setBusy(false) }
      }, [flash])

      // 保底自动续推（可开关，默认关）：本对话红任务超 autoResumeMin 分钟无进展/提醒 → 提醒一次；服务端冷却 cooldownMin 分钟、可回读
      useEffect(() => {
        if (!data || !data.state || !sessionId) return
        const stt = data.state; const a = stt.auto || {}
        if (!a.autoResume) return
        const allT = Array.isArray(stt.tasks) ? stt.tasks : []
        const mine = allT.filter((t) => t.status === 'open' && t.red && (t.sessionId === sessionId || (Array.isArray(t.sessions) && t.sessions.includes(sessionId))))
        const now = Date.now(); const min = Math.max(1, Number(a.autoResumeMin) || 30); const cd = Math.max(1, Number(a.cooldownMin) || 30) * 60000
        for (const t of mine) {
          const lastAct = Math.max(t.lastProgressAt ? Date.parse(t.lastProgressAt) : 0, t.lastAutoRemindAt ? Date.parse(t.lastAutoRemindAt) : 0, t.createdAt ? Date.parse(t.createdAt) : 0)
          if (now - lastAct < min * 60000) continue
          if (t.lastAutoRemindAt && now - Date.parse(t.lastAutoRemindAt) < cd) continue
          if (autoBusy.current[t.id]) continue
          autoBusy.current[t.id] = true
          ;(async () => {
            try {
              const r = await apiPost({ action: 'auto_remind', id: t.id, sessionId })
              if (!r || !r.ok) return
              const text = `[任务栏] 自动续推：标红任务 ${t.id}「${t.title}」已超过 ${min} 分钟无进展/提醒，请继续推进——先复验是否已解决（已解决带证据调用 taskbar_update(id="${t.id}", action="done", note="复验读数/产物路径") 销项），未解决有进展用 progress，无进展用 blocked；同一任务冷却 ${Math.round(cd / 60000)} 分钟。`
              const sent = await promptSession(ctx, sessionId, text)
              if (sent.ok && alive.current) flash(`自动续推已发：${t.id}`)
            } catch (e) { /* silent */ } finally { autoBusy.current[t.id] = false }
          })()
          break
        }
      }, [data, sessionId, ctx, flash])

      if (!data || !data.state) return h('div', { className: 'dtr-wrap' }, h('style', null, CSS), h('span', { className: 'dtr-empty' }, '任务栏加载中…'))
      const st = data.state
      const all = Array.isArray(st.tasks) ? st.tasks : []
      // 底部任务栏只显示本对话任务（严禁跨会话显示/操作其他会话任务，避免串话）
      const inScope = (t) => !!sessionId && (t.sessionId === sessionId || (Array.isArray(t.sessions) && t.sessions.includes(sessionId)))
      const open = all.filter((t) => t.status !== 'done' && inScope(t))
      const done = all.filter((t) => t.status === 'done' && inScope(t))
      const redOpen = all.filter((t) => t.status === 'open' && t.red && inScope(t))
      const anyRed = all.some((t) => t.status === 'open' && t.red && inScope(t))
      const modeLabel = { one_by_one: '逐个', sequential: '依次', round_robin: '轮番' }
      const auto = st.auto || { autoResume: false, autoResumeMin: 30, cooldownMin: 30 }
      const fmtShort = (iso) => { try { const d = new Date(iso); const p = (n) => String(n).padStart(2, '0'); return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}` } catch { return '' } }
      const redOrder = (() => {
        const list = redOpen.slice()
        if (!list.length) return list
        const act = list.find((t) => t.id === st.activeTaskId)
        if (act && (st.mode || 'one_by_one') !== 'round_robin') return [act].concat(list.filter((t) => t.id !== act.id))
        if (act && st.mode === 'round_robin') return [act].concat(list.filter((t) => t.id !== act.id))
        return list
      })()
      const dispatchRed = async () => {
        if (!redOpen.length) { flash('本对话没有未完成的标红任务'); return }
        const list = redOrder
        const text = `[任务栏] 请按标红队列（模式：${modeLabel[st.mode] || '逐个'}）逐个解决：${list.map((t) => `${t.id}（${t.title}）`).join('；')}。先复验每条是否已解决：已解决带证据调用 taskbar_update(id="tXXXX", action="done", note="复验读数/产物路径") 销项；未解决继续推进（有可验证进展调用 action="progress", note=进展）；每完成一条继续下一条；任一条连续 3 次无进展会自动暂停等用户意见。`
        try {
          const sent = await promptSession(ctx, sessionId, text)
          flash(sent.ok ? `已派发标红队列（${list.length} 条）给本对话` : '派发标红队列失败: ' + (sent.error || '未知错误'))
        } catch (e) { flash('派发标红队列失败: ' + String(e && e.message || e)) }
      }

      const onActivate = async (t) => {
        const r = await post({ action: 'click', id: t.id, sessionId })
        if (!r.ok) return
        const text = `[任务栏] 请立刻回到主线任务 ${t.id}「${t.title}」继续完成。先查看任务上下文与已有成果，避免重复做已完成的事；有可验证进展时调用 taskbar_update(id="${t.id}", action="progress", note=进展)，完成时调用 taskbar_update(id="${t.id}", action="done")，本轮无进展时调用 taskbar_update(id="${t.id}", action="blocked", note=原因)。`
        const ws = ctx.get ? ctx.get('uiWorkspace') : null
        const target = t.sessionId
        if (target && target !== sessionId) {
          const sent = await promptSession(ctx, target, text)
          if (sent.ok) {
            try { if (ws && typeof ws.openSession === 'function') ws.openSession(target) } catch (e) { flash('切会话失败: ' + (e.message || e)) }
            flash(`已跳到任务 ${t.id} 的主线会话`)
          } else {
            await post({ action: 'handoff', id: t.id, sessionId })
            const sent2 = await promptSession(ctx, sessionId, text)
            flash(sent2.ok ? `原会话不可用，已在当前对话同步接管任务 ${t.id}（避免重复）` : '切换失败: ' + sent2.error)
          }
        } else {
          if (target !== sessionId) await post({ action: 'handoff', id: t.id, sessionId })
          const sent = await promptSession(ctx, sessionId, text)
          flash(sent.ok ? `已切回任务 ${t.id} 主线` : '发送切回指令失败: ' + sent.error)
        }
      }
      const dot = (t) => h('button', { className: 'dtr-dot' + (t.red ? ' red' : ''), title: t.red ? '取消标红' : '标红（持续围绕此任务）', onClick: () => post({ action: t.red ? 'unred' : 'red', id: t.id }) }, '●')
      const item = (t, isDone) => h('div', { className: 'dtr-item' + (isDone ? ' dtr-done' : ''), key: t.id },
        isDone
          ? h('button', { className: 'dtr-check', title: '点此恢复任务', onClick: () => post({ action: 'reopen', id: t.id }) }, '↺')
          : h('button', { className: 'dtr-check', title: '完成并隐藏（打钩）', onClick: () => post({ action: 'done', id: t.id }) }, '○'),
        isDone ? null : dot(t),
        h('button', { className: 'dtr-name' + (st.activeTaskId === t.id ? ' active' : ''), title: '点击切回此任务主线', onClick: () => !isDone && onActivate(t) }, t.title),
        t.fails ? h('span', { className: 'dtr-badge', title: '连续无进展次数/上限' }, `${t.fails}/${st.maxFail || 3}`) : null,
        t.status === 'paused' ? h('span', { className: 'dtr-badge', title: t.pauseReason || '等用户意见' }, '等您意见') : null,
        (t.red && t.status === 'open') ? h('span', { className: 'dtr-badge dtr-blue', title: t.lastProgressAt ? `最近推进：${fmtShort(t.lastProgressAt)} ${String(t.lastProgress || '').slice(0, 80)}` : '红=未解决，待系统推进' }, (t.lastProgressAt && /待复验|已修|已解决|待销项/.test(String(t.lastProgress || ''))) ? '待复验销项' : (t.lastProgressAt ? `推进中 ${fmtShort(t.lastProgressAt)}` : '待解决')) : null,
        isDone ? h('span', { className: 'dtr-badge', title: t.doneNote ? '复验证据：' + t.doneNote : '无证据记录（仅提示不阻断）' }, t.doneNote ? '已销项·有证据' : '已销项') : null,
        isDone && t.doneNote ? h('span', { className: 'dtr-meta', title: t.doneNote }, '证据:' + String(t.doneNote).slice(0, 40)) : null,
        h('span', { className: 'dtr-meta' }, `${t.id} · ${({ command: '命令', requirement: '要求', mainline: '主线' })[t.type] || t.type || ''}`)
      )

      return h('div', { className: 'dtr-wrap' + (props.embedded ? ' dtr-embedded' : '') },
        h('style', null, CSS),
        h('div', { className: 'dtr-head' },
          h('span', { className: 'dtr-title' }, `本对话任务 · 未完成 ${open.length}`),
          h('select', { className: 'dtr-select', value: st.mode || 'one_by_one', title: '标红任务推进模式', onChange: (e) => post({ action: 'mode', mode: e.target.value }) },
            h('option', { value: 'one_by_one' }, '逐个'), h('option', { value: 'sequential' }, '依次'), h('option', { value: 'round_robin' }, '轮番')),
          h('button', { className: 'dtr-btn', title: '把本对话未完成任务全部标红/取消标红（不影响其他对话）', onClick: () => post({ action: 'red_all', red: !anyRed, sessionId }) }, anyRed ? '取消本对话标红' : '本对话全部标红'),
          h('button', { className: 'dtr-btn' + (showDone ? ' on' : ''), onClick: () => setShowDone((v) => !v) }, `已完成 ${done.length}`),
          h('button', { className: 'dtr-btn' + (auto.autoResume ? ' on' : ''), title: auto.autoResume ? `自动续推已开：红任务超过 ${auto.autoResumeMin} 分钟无进展/提醒时自动向本对话发一次“继续推进”指令；同一任务冷却 ${auto.cooldownMin} 分钟，可随时关闭` : '自动续推已关：点此开启（红任务超过 30 分钟无进展/提醒时自动提醒一次，同一任务冷却 30 分钟）', onClick: () => post({ action: 'auto_config', autoResume: !auto.autoResume }) }, auto.autoResume ? `自动续推:开(${auto.autoResumeMin}m)` : '自动续推:关'),
          redOpen.length ? h('button', { className: 'dtr-btn dtr-redgo', title: '点击让系统按当前模式（逐个/依次/轮番）派发解决本对话所有未完成标红任务；不切会话，直接向本对话投递 [任务栏] 指令', disabled: busy, onClick: () => { if (busy) return; setBusy(true); dispatchRed().finally(() => { if (alive.current) setBusy(false) }) } }, `● 标红 ${redOpen.length} · 让系统解决`) : null,
          msg ? h('span', { className: 'dtr-msg' }, msg) : null
        ),
        h('div', { className: 'dtr-list' },
          open.length ? open.map((t) => item(t, false)) : h('span', { className: 'dtr-empty' }, '暂无未完成任务（AI 会自动挂账，您也可下方手动新增）'),
          showDone ? done.map((t) => item(t, true)) : null
        ),
        h('div', { className: 'dtr-add' },
          h('input', { value: draft, placeholder: '手动新增任务（命令/要求/主线），回车添加', disabled: busy, onChange: (e) => setDraft(e.target.value), onKeyDown: (e) => { if (e.key === 'Enter' && draft.trim()) { const title = draft.trim(); setDraft(''); post({ action: 'add', title, type: 'requirement', sessionId }) } } }),
          h('button', { className: 'dtr-btn', disabled: busy || !draft.trim(), onClick: () => { const title = draft.trim(); if (!title) return; setDraft(''); post({ action: 'add', title, type: 'requirement', sessionId }) } }, '添加')
        )
      )
    }

    function TaskbarSlot(props) {
      const [hidden, setHidden] = useState(() => (typeof window !== 'undefined' && !!window.__dshPluginDockSide))
      useEffect(() => {
        const on = () => setHidden(typeof window !== 'undefined' && !!window.__dshPluginDockSide)
        window.addEventListener('dsh-plugin-dock-ready', on)
        return () => window.removeEventListener('dsh-plugin-dock-ready', on)
      }, [])
      if (hidden) return null
      return h(TaskbarDock, Object.assign({}, props))
    }

    if (typeof window !== 'undefined') {
      window.__dshTaskbarReminder = { Component: TaskbarDock, version: 1 }
      try { window.dispatchEvent(new Event('dsh-taskbar-reminder-ready')) } catch (e) {}
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        sharedCtx = ctx
        ctx.slots.inject('conversation.composer.dock', () => ctx.slots.register({
          name: 'conversation.composer.dock', id: 'taskbar-reminder', order: 20, label: '任务栏',
        }, (props) => h(TaskbarSlot, Object.assign({}, props, { _ctx: ctx }))))
      },
    }
  },
})
