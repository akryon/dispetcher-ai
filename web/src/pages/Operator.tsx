import { useEffect, useMemo, useState } from 'react'
import { Activity, Bot, ChevronDown, Map, PhoneCall, QrCode, ShieldCheck, Wifi, WifiOff, X } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { useLive } from '../lib/live'
import CallList from '../components/CallList'
import CallPanel from '../components/CallPanel'
import CardPanel from '../components/CardPanel'
import MapView from '../components/MapView'
import ShiftView from '../components/ShiftView'
import SecurityView from '../components/SecurityView'

type View = 'console' | 'shift' | 'security'

export default function Operator() {
  const { snap, online, caps, send } = useLive('operator')
  const [view, setView] = useState<View>('console')
  const [selected, setSelected] = useState<string | null>(null)
  const [scripts, setScripts] = useState<{ id: string; label: string }[]>([])
  const [demoOpen, setDemoOpen] = useState(false)
  const [qr, setQr] = useState(false)

  useEffect(() => { fetch('/api/scripts').then((r) => r.json()).then(setScripts).catch(() => {}) }, [])

  // Автоматически открываем новый звонок, если оператор сейчас ни с кем не работает
  const calls = snap?.calls ?? []
  const current = calls.find((c) => c.id === selected) ?? null
  useEffect(() => {
    const busy = current && (current.status === 'active' || current.status === 'ringing' || current.status === 'ai')
    if (busy) return
    const next = [...calls].reverse().find((c) => c.status === 'ringing' || c.status === 'ai' || c.status === 'active')
    if (next && next.id !== selected) setSelected(next.id)
  }, [calls.map((c) => c.id + c.status).join()])

  const kpi = useMemo(() => ({
    queue: calls.filter((c) => c.status === 'ringing').length,
    ai: calls.filter((c) => c.status === 'ai').length,
    active: calls.filter((c) => c.status === 'active').length,
    incidents: snap?.incidents.filter((i) => i.status !== 'closed').length ?? 0,
  }), [snap])

  const phoneUrl = `${location.origin}/112`

  if (!snap) return <div className="grid h-full place-items-center text-slate-400">Подключение к серверу…</div>

  return (
    <div className="flex h-full flex-col">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-white/10 bg-ink-900 px-4 py-2.5">
        <div className="flex items-center gap-2.5">
          <span className="grid size-9 place-items-center rounded-lg bg-rose-500/15 text-rose-400"><Activity size={20} /></span>
          <div className="leading-tight">
            <div className="font-semibold tracking-tight">Dispetcher <span className="text-rose-400">AI</span></div>
            <div className="hidden text-[11px] text-slate-400 2xl:block">ИИ-напарник оператора 112</div>
          </div>
        </div>

        <nav className="ml-4 flex rounded-lg bg-ink-800 p-1 text-sm ring-1 ring-white/5">
          {([['console', 'Пульт оператора', PhoneCall], ['shift', 'Карта смены', Map], ['security', 'Kiberxavfsizlik', ShieldCheck]] as const).map(([k, label, Icon]) => (
            <button key={k} onClick={() => setView(k)} className={`flex items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 transition ${view === k ? 'bg-ink-600 text-white' : 'text-slate-400 hover:text-slate-200'}`}>
              <Icon size={15} />{label}{k === 'security' && snap.security.length > 0 && <span className="ml-1 rounded-full bg-rose-500 px-1.5 text-[10px] text-white">{snap.security.length}</span>}
            </button>
          ))}
        </nav>

        <div className="ml-auto flex flex-wrap items-center gap-2 text-xs">
          {[['В очереди', kpi.queue, 'text-rose-300'], ['У ИИ', kpi.ai, 'text-violet-300'], ['На линии', kpi.active, 'text-cyan-300'], ['События', kpi.incidents, 'text-amber-300']].map(([l, v, cls]) => (
            <div key={l as string} className="hidden whitespace-nowrap rounded-lg xl:block bg-ink-800 px-2.5 py-1.5 ring-1 ring-white/5">
              <span className="text-slate-400">{l}</span> <span className={`font-mono text-sm font-medium ${cls}`}>{v}</span>
            </div>
          ))}

          <button onClick={() => send({ type: 'settings', aiFirstLine: !snap.settings.aiFirstLine })}
            className={`flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 ring-1 transition ${snap.settings.aiFirstLine ? 'bg-violet-500/20 text-violet-100 ring-violet-400/50' : 'bg-ink-800 text-slate-300 ring-white/10 hover:bg-ink-700'}`}>
            <Bot size={15} />ИИ-линия: {snap.settings.aiFirstLine ? 'вкл' : 'выкл'}
          </button>

          <div className="relative">
            <button onClick={() => setDemoOpen((v) => !v)} className="flex items-center gap-1 whitespace-nowrap rounded-lg bg-ink-800 px-3 py-1.5 text-slate-200 ring-1 ring-white/10 hover:bg-ink-700">
              Демо-звонок <ChevronDown size={14} />
            </button>
            {demoOpen && (
              <div className="absolute right-0 z-[1000] mt-1 w-72 rounded-xl bg-ink-800 p-1.5 shadow-2xl ring-1 ring-white/10">
                {scripts.map((s) => (
                  <button key={s.id} onClick={() => { send({ type: 'demo.play', id: s.id }); setDemoOpen(false); setView('console') }}
                    className="block w-full rounded-lg px-3 py-2 text-left text-sm text-slate-200 hover:bg-ink-700">{s.label}</button>
                ))}
              </div>
            )}
          </div>

          <button onClick={() => setQr(true)} className="flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-rose-500 px-3 py-1.5 font-medium text-white hover:bg-rose-400"><QrCode size={15} />Звонок с телефона</button>
          <span title={online ? 'Связь с сервером есть' : 'Нет связи'} className={online ? 'text-emerald-400' : 'text-rose-400'}>{online ? <Wifi size={16} /> : <WifiOff size={16} />}</span>
        </div>
      </header>

      {!caps.ai && <div className="bg-amber-500/10 px-4 py-1 text-center text-xs text-amber-200">ИИ работает в резервном режиме (правила). Добавьте ANTHROPIC_API_KEY для полного анализа Claude.</div>}

      <main className="min-h-0 flex-1">
        {view === 'console' && (
          <div className="grid h-full grid-cols-[240px_minmax(0,1fr)_380px] 2xl:grid-cols-[290px_minmax(0,1fr)_440px]">
            <aside className="min-h-0 border-r border-white/10 bg-ink-900"><CallList calls={calls} selected={selected} onSelect={setSelected} /></aside>
            <section className="min-h-0 bg-ink-950">
              {current ? <CallPanel call={current} send={send} /> : (
                <div className="grid h-full place-items-center p-8 text-center text-slate-400">
                  <div><PhoneCall className="mx-auto mb-3 text-slate-500" size={32} /><p>Нет активных вызовов</p><p className="mt-1 text-sm text-slate-500">Запустите демо-звонок или позвоните с телефона по QR-коду</p></div>
                </div>
              )}
            </section>
            <aside className="flex min-h-0 flex-col gap-3 overflow-y-auto border-l border-white/10 bg-ink-900 p-3">
              {current && <CardPanel call={current} send={send} />}
              <div className="h-64 shrink-0">
                <MapView incidents={snap.incidents} zones={snap.zones} call={current} focus={current?.speechLoc ?? current?.gps ?? null} zoom={11} />
              </div>
            </aside>
          </div>
        )}
        {view === 'shift' && <ShiftView snap={snap} send={send} />}
        {view === 'security' && <SecurityView snap={snap} send={send} />}
      </main>

      {qr && (
        <div className="fixed inset-0 z-[2000] grid place-items-center bg-black/60 p-4" onClick={() => setQr(false)}>
          <div className="relative rounded-2xl bg-ink-850 p-6 text-center ring-1 ring-white/10" onClick={(e) => e.stopPropagation()}>
            <button onClick={() => setQr(false)} className="absolute right-3 top-3 text-slate-400 hover:text-white" aria-label="Закрыть"><X size={18} /></button>
            <h3 className="mb-1 text-lg font-medium">Позвоните в 112 с телефона</h3>
            <p className="mb-4 text-sm text-slate-400">Отсканируйте код и нажмите кнопку вызова</p>
            <div className="inline-block rounded-xl bg-white p-4"><QRCodeSVG value={phoneUrl} size={220} /></div>
            <p className="mt-3 font-mono text-xs text-slate-400">{phoneUrl}</p>
          </div>
        </div>
      )}
    </div>
  )
}
