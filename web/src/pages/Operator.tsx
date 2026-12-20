import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, LogOut, Moon, PhoneCall, QrCode, Smartphone, Sun, X } from 'lucide-react'
import { useTheme } from '../lib/theme'
import ShiftSummary from '../components/ShiftSummary'
import { QRCodeSVG } from 'qrcode.react'
import { fmtClock, getToken, setToken, useLive, useNow } from '../lib/live'
import CallList from '../components/CallList'
import CallPanel from '../components/CallPanel'
import CardPanel from '../components/CardPanel'
import MapView from '../components/MapView'
import ShiftView from '../components/ShiftView'
import SecurityView from '../components/SecurityView'
import ForecastView from '../components/ForecastView'
import Login from './Login'
import { Button, Empty } from '../components/ui/kit'

type View = 'console' | 'shift' | 'forecast' | 'security'
const VIEWS: [View, string][] = [['console', 'Пульт'], ['shift', 'Карта смены'], ['forecast', 'Прогноз'], ['security', 'Безопасность']]

function Logo() {
  return (
    <div className="flex items-center gap-2.5">
      {/* знак: «112» в рамке, как маркировка на пульте */}
      <span className="num grid h-6 place-items-center rounded-[4px] border border-p1/60 px-1.5 text-[11px] font-semibold leading-none text-p1">112</span>
      <span className="whitespace-nowrap text-[15px] font-semibold tracking-tight">Dispetcher<span className="text-fg-faint"> AI</span></span>
    </div>
  )
}

export default function Operator() {
  const [token, setTok] = useState(getToken())
  const logout = useCallback(() => { setToken(''); setTok('') }, [])
  if (!token) return <Login onLogin={(t) => { setToken(t); setTok(t) }} />
  return <Console token={token} logout={logout} />
}

function Console({ token, logout }: { token: string; logout: () => void }) {
  const { snap, online, caps, send } = useLive('operator', token, logout)
  const now = useNow()
  const [view, setView] = useState<View>('console')
  const [selected, setSelected] = useState<string | null>(null)
  const [scripts, setScripts] = useState<{ id: string; label: string }[]>([])
  const [demoOpen, setDemoOpen] = useState(false)
  const [qr, setQr] = useState(false)
  const demoRef = useRef<HTMLDivElement>(null)
  const [theme, setTheme] = useTheme()

  useEffect(() => { fetch('/api/scripts').then((r) => r.json()).then(setScripts).catch(() => {}) }, [])
  useEffect(() => {
    if (!demoOpen) return
    const close = (e: MouseEvent) => { if (!demoRef.current?.contains(e.target as Node)) setDemoOpen(false) }
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setDemoOpen(false)
    document.addEventListener('mousedown', close); document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc) }
  }, [demoOpen])

  const calls = snap?.calls ?? []
  const current = calls.find((c) => c.id === selected) ?? null
  // Новый звонок открывается сам, если оператор сейчас ни с кем не говорит
  useEffect(() => {
    const busy = current && (current.status === 'active' || current.status === 'ringing' || current.status === 'ai')
    if (busy) return
    const next = [...calls].reverse().find((c) => c.status === 'ringing' || c.status === 'ai' || c.status === 'active')
    if (next && next.id !== selected) setSelected(next.id)
    // Без живых вызовов показываем последний обработанный, чтобы пульт не был пустым
    else if (!next && !current && calls.length) setSelected(([...calls].reverse().find((c) => c.incidentId && !c.duplicateOf && c.card?.priority === 1) ?? calls.at(-1)!).id)
  }, [calls.map((c) => c.id + c.status).join()]) // eslint-disable-line

  const kpi = useMemo(() => ({
    queue: calls.filter((c) => c.status === 'ringing').length,
    ai: calls.filter((c) => c.status === 'ai').length,
    active: calls.filter((c) => c.status === 'active').length,
    incidents: snap?.incidents.filter((i) => i.status !== 'closed').length ?? 0,
  }), [snap]) // eslint-disable-line

  const phoneUrl = `${location.origin}/112`

  if (!snap) return (
    <div className="grid h-full place-items-center">
      <div className="text-center"><Logo /><p className="mt-3 text-[13px] text-fg-faint">{online ? 'Загружаем смену…' : 'Подключаемся к серверу… Бесплатный сервер может просыпаться до минуты.'}</p></div>
    </div>
  )

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-12 shrink-0 items-center gap-4 xl:gap-6 border-b border-line bg-panel pl-4 pr-3">
        <Logo />
        <nav className="flex h-full items-stretch gap-1" aria-label="Разделы">
          {VIEWS.map(([k, label]) => (
            <button key={k} onClick={() => setView(k)} aria-current={view === k ? 'page' : undefined}
              className={`relative flex items-center gap-1.5 whitespace-nowrap px-2.5 text-[13px] transition-colors ${view === k ? 'text-fg' : 'text-fg-faint hover:text-fg-muted'}`}>
              {label}
              {k === 'security' && snap.security.length > 0 && <span className="num rounded bg-p1/15 px-1 text-[10px] text-p1">{snap.security.length}</span>}
              {view === k && <span className="absolute inset-x-2 -bottom-px h-[2px] rounded-full bg-fg" />}
            </button>
          ))}
        </nav>

        {/* Состояние линии: компактной строкой, как табло */}
        <dl className="ml-auto hidden items-center gap-4 whitespace-nowrap text-xs xl:flex">
          {([['Ждут', kpi.queue, kpi.queue ? 'text-p1' : ''], ['ИИ', kpi.ai, kpi.ai ? 'text-ai' : ''], ['Линия', kpi.active, ''], ['Событий', kpi.incidents, '']] as const).map(([k, v, cls]) => (
            <div key={k} className="flex items-baseline gap-1.5"><dt className="text-fg-faint">{k}</dt><dd className={`num text-sm font-medium ${cls || 'text-fg'}`}>{v}</dd></div>
          ))}
          <span className="hidden h-4 w-px bg-line-strong 2xl:block" />
          <span className="num hidden text-sm text-fg-muted 2xl:block">{fmtClock(now)}</span>
        </dl>

        <div className="flex items-center gap-2">
          <button role="switch" aria-checked={snap.settings.aiFirstLine} onClick={() => send({ type: 'settings', aiFirstLine: !snap.settings.aiFirstLine })}
            className="ml-auto flex h-8 items-center gap-2 whitespace-nowrap rounded-md px-2.5 xl:ml-0 text-[13px] text-fg-muted ring-1 ring-line-strong transition-colors hover:bg-hover hover:text-fg" title="ИИ отвечает первым, пока операторы заняты">
            <span className={`relative h-4 w-7 rounded-full transition-colors ${snap.settings.aiFirstLine ? 'bg-ai' : 'bg-fg-faint/40'}`}>
              <span className={`absolute top-0.5 size-3 rounded-full bg-canvas transition-[left] ${snap.settings.aiFirstLine ? 'left-3.5' : 'left-0.5'}`} />
            </span>
            ИИ-линия
          </button>

          <div className="relative" ref={demoRef}>
            <Button onClick={() => setDemoOpen((v) => !v)} aria-expanded={demoOpen} aria-haspopup="menu">Демо-вызов<ChevronDown size={13} className="text-fg-faint" /></Button>
            {demoOpen && (
              <div role="menu" className="absolute right-0 z-[1000] mt-1.5 w-80 overflow-hidden rounded-lg border border-line-strong bg-raised py-1 shadow-2xl shadow-black/50">
                <div className="label px-3 pb-1 pt-2">Сценарии для показа</div>
                {scripts.map((s) => (
                  <button role="menuitem" key={s.id} onClick={() => { send({ type: 'demo.play', id: s.id }); setDemoOpen(false); setView('console') }}
                    className="block w-full px-3 py-2 text-left text-[13px] text-fg-muted hover:bg-hover hover:text-fg">{s.label}</button>
                ))}
              </div>
            )}
          </div>

          <Button tone="primary" onClick={() => setQr(true)}><Smartphone size={14} />Звонок с телефона</Button>
          <span title={online ? 'Связь с сервером есть' : 'Нет связи с сервером'} className={`ml-1 size-2 rounded-full ${online ? 'bg-ok' : 'bg-p1'}`} />
          <Button tone="ghost" size="sm" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label={theme === 'dark' ? 'Светлая тема' : 'Тёмная тема'} title={theme === 'dark' ? 'Светлая тема' : 'Тёмная тема'}>{theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}</Button>
          <Button tone="ghost" size="sm" onClick={logout} aria-label="Выйти" title="Выйти"><LogOut size={14} /></Button>
        </div>
      </header>

      {!caps.ai && <div className="border-b border-p2/20 bg-p2/[0.06] px-4 py-1.5 text-center text-xs text-p2">Claude недоступен, карточки заполняются по правилам. Проверьте ANTHROPIC_API_KEY на сервере.</div>}
      {!online && <div className="border-b border-p1/20 bg-p1/[0.06] px-4 py-1.5 text-center text-xs text-p1">Связь с сервером потеряна, переподключаемся…</div>}

      <main className="min-h-0 flex-1">
        {view === 'console' && (
          <div className="grid h-full grid-cols-[272px_minmax(0,1fr)_380px] 2xl:grid-cols-[300px_minmax(0,1fr)_420px]">
            <aside className="flex min-h-0 flex-col border-r border-line bg-panel" aria-label="Очередь вызовов">
              <div className="min-h-0 flex-1"><CallList calls={calls} selected={selected} onSelect={setSelected} /></div>
              <ShiftSummary snap={snap} />
            </aside>
            <section className="min-h-0 bg-canvas">
              {current ? <CallPanel call={current} send={send} /> : (
                <Empty icon={<PhoneCall size={18} />} title="Сейчас нет вызовов" hint="Покажите систему на демо-сценарии или позвоните с телефона по QR-коду."
                  action={<div className="flex justify-center gap-2"><Button onClick={() => setDemoOpen(true)}>Демо-вызов</Button><Button tone="primary" onClick={() => setQr(true)}><QrCode size={14} />QR-код</Button></div>} />
              )}
            </section>
            <aside className="flex min-h-0 flex-col border-l border-line bg-panel" aria-label="Карточка вызова">
              <div className="min-h-0 flex-1 overflow-y-auto">{current ? <CardPanel call={current} send={send} /> : <p className="px-4 py-6 text-[13px] text-fg-faint">Выберите вызов в очереди слева.</p>}</div>
              <div className="h-56 shrink-0 border-t border-line 2xl:h-64">
                <MapView incidents={snap.incidents} zones={snap.zones} call={current} focus={current?.speechLoc ?? current?.gps ?? null} zoom={11} />
              </div>
            </aside>
          </div>
        )}
        {view === 'shift' && <ShiftView snap={snap} send={send} />}
        {view === 'forecast' && <ForecastView />}
        {view === 'security' && <SecurityView snap={snap} send={send} />}
      </main>

      {qr && (
        <div className="fixed inset-0 z-[2000] grid place-items-center bg-black/70 p-4 backdrop-blur-sm" onClick={() => setQr(false)} role="dialog" aria-modal="true" aria-label="Позвонить с телефона">
          <div className="relative w-[340px] rounded-xl border border-line-strong bg-raised p-6 text-center" onClick={(e) => e.stopPropagation()}>
            <button onClick={() => setQr(false)} className="absolute right-3 top-3 rounded p-1 text-fg-faint hover:bg-hover hover:text-fg" aria-label="Закрыть"><X size={16} /></button>
            <div className="label">Демо-звонок</div>
            <h3 className="mt-1 text-lg font-semibold tracking-tight">Позвоните в 112 с телефона</h3>
            <p className="mt-1 text-[13px] text-fg-muted">Наведите камеру на код и нажмите кнопку вызова</p>
            <div className="mx-auto mt-5 w-fit rounded-lg bg-white p-3"><QRCodeSVG value={phoneUrl} size={200} /></div>
            <p className="num mt-4 text-xs text-fg-faint">{phoneUrl.replace(/^https?:\/\//, '')}</p>
          </div>
        </div>
      )}
    </div>
  )
}
