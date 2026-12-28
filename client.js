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
.dtr-wrap{width:100%;box-sizing:border-box;padding:4px 10px 6px;font-size:12px;line-height:1.45;color:var(--dsw-alias-text-secondary,#64748b);}
.dtr-head{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:3px;}
.dtr-title{font-weight:600;color:var(--dsw-alias-text-primary,#e5e7eb);}
.dtr-btn{border:1px solid var(--dsw-alias-border-l2,#334155);background:transparent;color:inherit;border-radius:6px;padding:1px 7px;font-size:11px;cursor:pointer;line-height:1.5;}
.dtr-btn:hover{border-color:var(--dsw-alias-accent,#f59e0b);}
.dtr-btn.on{border-color:var(--dsw-alias-accent,#f59e0b);color:var(--dsw-alias-accent,#f59e0b);}
.dtr-select{border:1px solid var(--dsw-alias-border-l2,#334155);background:transparent;color:inherit;border-radius:6px;padding:1px 4px;font-size:11px;}
.dtr-list{display:flex;flex-direction:column;gap:2px;max-height:132px;overflow:auto;}
.dtr-item{display:flex;align-items:center;gap:5px;padding:1px 0;min-width:0;}
.dtr-dot{border:none;background:transparent;cursor:pointer;padding:0 1px;font-size:13px;line-height:1;color:#64748b;}
.dtr-dot.red{color:#ef4444;}
.dtr-check{border:none;background:transparent;cursor:pointer;padding:0 1px;font-size:12px;line-height:1;color:#22c55e;}
.dtr-name{border:none;background:transparent;color:inherit;cursor:pointer;padding:0;font-size:12px;text-align:left;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:46vw;}
.dtr-name:hover{color:var(--dsw-alias-accent,#f59e0b);text-decoration:underline;}
.dtr-name.active{color:#f59e0b;font-weight:600;}
.dtr-meta{font-size:10px;opacity:.7;white-space:nowrap;}
.dtr-badge{font-size:10px;border-radius:4px;padding:0 4px;background:rgba(239,68,68,.15);color:#ef4444;}
.dtr-done .dtr-name{text-decoration:line-through;opacity:.6;}
.dtr-add{display:flex;gap:4px;align-items:center;margin-top:3px;}
.dtr-add input{flex:1;min-width:90px;background:transparent;border:1px solid var(--dsw-alias-border-l2,#334155);color:inherit;border-radius:6px;padding:2px 6px;font-size:11px;}
.dtr-msg{font-size:10px;color:#f59e0b;margin-left:6px;}
.dtr-empty{opacity:.65;font-size:11px;}
`
    async function promptSession(ctx, sessionId, text) {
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

    function TaskbarDock(props) {
      const ctx = props._ctx
      const sessionId = props.sessionId
      const [data, setData] = useState(null)
      const [scope, setScope] = useState('current')
      const [showDone, setShowDone] = useState(false)
      const [draft, setDraft] = useState('')
      const [msg, setMsg] = useState('')
      const [busy, setBusy] = useState(false)
      const alive = useRef(true)
      const msgTimer = useRef(null)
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

      if (!data || !data.state) return h('div', { className: 'dtr-wrap' }, h('style', null, CSS), h('span', { className: 'dtr-empty' }, '任务栏加载中…'))
      const st = data.state
      const all = Array.isArray(st.tasks) ? st.tasks : []
      const inScope = (t) => scope === 'all' || !t.sessionId || t.sessionId === sessionId || (Array.isArray(t.sessions) && t.sessions.includes(sessionId))
      const open = all.filter((t) => t.status !== 'done' && inScope(t))
      const done = all.filter((t) => t.status === 'done' && inScope(t))
      const redOpen = all.filter((t) => t.status === 'open' && t.red && inScope(t))
      const anyRed = all.some((t) => t.status === 'open' && t.red)
      const modeLabel = { one_by_one: '逐个', sequential: '依次', round_robin: '轮番' }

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
        h('span', { className: 'dtr-meta' }, `${t.id} · ${({ command: '命令', requirement: '要求', mainline: '主线' })[t.type] || t.type || ''}`)
      )

      return h('div', { className: 'dtr-wrap' },
        h('style', null, CSS),
        h('div', { className: 'dtr-head' },
          h('span', { className: 'dtr-title' }, `📋 任务栏 · 未完成 ${open.length}`),
          h('button', { className: 'dtr-btn' + (scope === 'current' ? ' on' : ''), onClick: () => setScope('current') }, '本对话'),
          h('button', { className: 'dtr-btn' + (scope === 'all' ? ' on' : ''), onClick: () => setScope('all') }, '全部'),
          h('select', { className: 'dtr-select', value: st.mode || 'one_by_one', title: '标红任务推进模式', onChange: (e) => post({ action: 'mode', mode: e.target.value }) },
            h('option', { value: 'one_by_one' }, '逐个'), h('option', { value: 'sequential' }, '依次'), h('option', { value: 'round_robin' }, '轮番')),
          h('button', { className: 'dtr-btn', title: '全部未完成任务标红/取消', onClick: () => post({ action: 'red_all', red: !anyRed }) }, anyRed ? '取消全部标红' : '全部标红'),
          h('button', { className: 'dtr-btn' + (showDone ? ' on' : ''), onClick: () => setShowDone((v) => !v) }, `已完成 ${done.length}`),
          redOpen.length ? h('span', { className: 'dtr-badge' }, `● 标红 ${redOpen.length}`) : null,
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

    return {
      inject: ['slots'],
      apply(ctx) {
        ctx.slots.inject('conversation.composer.dock', () => ctx.slots.register({
          name: 'conversation.composer.dock', id: 'taskbar-reminder', order: 20, label: '任务栏',
        }, (props) => h(TaskbarDock, Object.assign({}, props, { _ctx: ctx }))))
      },
    }
  },
})
