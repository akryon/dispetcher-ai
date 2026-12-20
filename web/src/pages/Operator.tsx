import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Check, ChevronDown, LogOut, Moon, Palette, PhoneCall, QrCode, Smartphone, Sun, X } from 'lucide-react'
import { FRAMES, useFrame, useTheme } from '../lib/theme'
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
import { tr, useLang } from '../lib/i18n'
import LangSwitch from '../components/LangSwitch'

type View = 'console' | 'shift' | 'forecast' | 'security'
const VIEWS: [View, string][] = [['console', 'Пульт'], ['shift', 'Карта смены'], ['forecast', 'Прогноз'], ['security', 'Безопасность']]

function Logo() {
  return (
    <div className="flex items-center gap-2.5">
      {/* знак: «112» в рамке, как маркировка на пульте */}
      <span className="num grid h-7 place-items-center rounded-lg bg-accent px-2 text-[12px] font-bold leading-none text-white">112</span>
      <span className="whitespace-nowrap text-[15px] font-semibold tracking-tight">Dispetcher <span className="font-normal text-nav-muted">AI</span></span>
    </div>
  )
}

export default function Operator() {
  useLang() // перерисовать весь пульт при смене языка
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
  useLang()
  const [frame, setFrame] = useFrame()
  const [palOpen, setPalOpen] = useState(false)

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
      <div className="text-center"><Logo /><p className="mt-3 text-[13px] text-fg-faint">{online ? tr('Загружаем смену…') : tr('Подключаемся к серверу… Бесплатный сервер может просыпаться до минуты.')}</p></div>
    </div>
  )

  const navBtn = 'flex h-9 items-center gap-2 whitespace-nowrap rounded-lg px-3 text-[13px] text-nav-fg/90 transition-colors hover:bg-nav-2'
  return (
    <div className="flex h-full flex-col bg-canvas">
      {/* Шапка — часть «рамки» (30%) */}
      <header className="flex h-14 shrink-0 items-center gap-4 bg-nav pl-5 pr-3 text-nav-fg xl:gap-6">
        <Logo />
        <nav className="flex items-center gap-1 rounded-xl bg-white/5 p-1" aria-label={tr('Разделы')}>
          {VIEWS.map(([k, label]) => (
            <button key={k} onClick={() => setView(k)} aria-current={view === k ? 'page' : undefined}
              className={`flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-[13px] transition-colors ${view === k ? 'bg-panel font-medium text-fg shadow-sm' : 'text-nav-muted hover:text-nav-fg'}`}>
              {tr(label)}
              {k === 'security' && snap.security.length > 0 && <span className="num rounded-full bg-accent px-1.5 text-[10px] font-semibold leading-4 text-white">{snap.security.length}</span>}
            </button>
          ))}
        </nav>

        <div className="ml-auto hidden items-center gap-4 text-[13px] xl:flex">
          {([[tr('ждут'), kpi.queue, kpi.queue > 0], [tr('у ИИ'), kpi.ai, false], [tr('на линии'), kpi.active, false]] as const).map(([k, v, hot]) => (
            <span key={k} className="flex items-baseline gap-1.5 whitespace-nowrap text-nav-muted"><span className={`num text-base font-semibold ${hot ? 'text-accent' : 'text-nav-fg'}`}>{v}</span>{k}</span>
          ))}
          <span className="num hidden text-nav-muted 2xl:block">{fmtClock(now)}</span>
        </div>

        <div className="ml-auto flex items-center gap-1 xl:ml-0">
          <button role="switch" aria-checked={snap.settings.aiFirstLine} onClick={() => send({ type: 'settings', aiFirstLine: !snap.settings.aiFirstLine })} className={navBtn} title={tr('ИИ отвечает первым, когда операторы заняты')}>
            <span className={`relative h-[18px] w-8 rounded-full transition-colors ${snap.settings.aiFirstLine ? 'bg-ai' : 'bg-white/20'}`}>
              <span className={`absolute top-[3px] size-3 rounded-full bg-white transition-[left] ${snap.settings.aiFirstLine ? 'left-[17px]' : 'left-[3px]'}`} />
            </span>
            {tr('ИИ-линия')}
          </button>
          <div className="relative" ref={demoRef}>
            <button onClick={() => setDemoOpen((v) => !v)} aria-expanded={demoOpen} aria-haspopup="menu" className={navBtn}>{tr('Демо')}<ChevronDown size={14} className="text-nav-muted" /></button>
            {demoOpen && (
              <div role="menu" className="absolute right-0 z-[1000] mt-2 w-80 overflow-hidden rounded-xl bg-panel py-1.5 text-fg shadow-2xl ring-1 ring-line">
                <div className="px-3 pb-1 pt-1.5 text-xs text-fg-faint">{tr('Запустить демо-вызов')}</div>
                {scripts.map((s) => (
                  <button role="menuitem" key={s.id} onClick={() => { send({ type: 'demo.play', id: s.id }); setDemoOpen(false); setView('console') }}
                    className="block w-full px-3 py-2 text-left text-[13px] text-fg-muted hover:bg-hover hover:text-fg">{s.label}</button>
                ))}
              </div>
            )}
          </div>
          <button onClick={() => setQr(true)} className="ml-1 flex h-9 items-center gap-2 whitespace-nowrap rounded-lg bg-accent px-3.5 text-[13px] font-medium text-white hover:brightness-105"><Smartphone size={15} />{tr('Позвонить в 112')}</button>
          <span className="mx-2 h-5 w-px bg-nav-line" />
          <LangSwitch dark />
          <span title={online ? tr('Связь с сервером есть') : tr('Нет связи с сервером')} className={`size-2 rounded-full ${online ? 'bg-ok' : 'bg-accent'}`} />
          <div className="relative">
            <button onClick={() => setPalOpen((v) => !v)} aria-expanded={palOpen} className="grid size-9 place-items-center rounded-lg text-nav-muted hover:bg-nav-2 hover:text-nav-fg" aria-label={tr('Цвет оформления')} title={tr('Цвет оформления')}><Palette size={16} /></button>
            {palOpen && (
              <div className="absolute right-0 z-[1000] mt-2 w-60 rounded-xl bg-panel p-2 text-fg shadow-2xl ring-1 ring-line" onMouseLeave={() => setPalOpen(false)}>
                <div className="px-2 pb-1.5 pt-1 text-xs text-fg-faint">{tr('Цвет шапки и очереди')}</div>
                {FRAMES.map((f) => (
                  <button key={f.id} onClick={() => setFrame(f.id)} className="flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left text-[13px] hover:bg-hover">
                    <span className="flex">
                      <span className="size-5 rounded-l-md" style={{ background: f.color }} />
                      <span className="size-5 bg-[#f3f1ec] ring-1 ring-inset ring-black/5" />
                      <span className="size-5 rounded-r-md bg-[#e4543f]" />
                    </span>
                    <span className="flex-1">{f.name}</span>
                    {frame === f.id && <Check size={14} className="text-ok" />}
                  </button>
                ))}
              </div>
            )}
          </div>
          <button onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} className="grid size-9 place-items-center rounded-lg text-nav-muted hover:bg-nav-2 hover:text-nav-fg" aria-label={theme === 'dark' ? tr('Дневная тема') : tr('Ночная тема')} title={theme === 'dark' ? tr('Дневная тема') : tr('Ночная тема')}>{theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}</button>
          <button onClick={logout} className="grid size-9 place-items-center rounded-lg text-nav-muted hover:bg-nav-2 hover:text-nav-fg" aria-label={tr('Выйти')} title={tr('Выйти')}><LogOut size={16} /></button>
        </div>
      </header>

      {!caps.ai && <div className="bg-p2/10 px-4 py-1.5 text-center text-xs text-p2">{tr('Claude недоступен, карточки заполняются по правилам. Проверьте ANTHROPIC_API_KEY.')}</div>}
      {!online && <div className="bg-accent/10 px-4 py-1.5 text-center text-xs text-accent">{tr('Связь с сервером потеряна, переподключаемся…')}</div>}

      <main className="min-h-0 flex-1">
        {view === 'console' && (
          <div className="grid h-full grid-cols-[288px_minmax(0,1fr)_380px] 2xl:grid-cols-[312px_minmax(0,1fr)_420px]">
            <aside className="flex min-h-0 flex-col bg-nav" aria-label={tr('Очередь вызовов')}>
              <div className="min-h-0 flex-1"><CallList calls={calls} selected={selected} onSelect={setSelected} /></div>
              <ShiftSummary snap={snap} />
            </aside>
            <section className="min-h-0 p-4 pr-2">
              {current ? <CallPanel call={current} send={send} /> : (
                <div className="h-full rounded-2xl bg-panel ring-1 ring-line">
                  <Empty icon={<PhoneCall size={18} />} title={tr('Сейчас нет вызовов')} hint={tr('Покажите систему на демо-вызове или позвоните с телефона по QR-коду.')}
                    action={<div className="flex justify-center gap-2"><Button onClick={() => setDemoOpen(true)}>{tr('Демо-вызов')}</Button><Button tone="danger" onClick={() => setQr(true)}><QrCode size={14} />{tr('QR-код')}</Button></div>} />
                </div>
              )}
            </section>
            <aside className="flex min-h-0 flex-col gap-3 p-4 pl-2" aria-label={tr('Карточка вызова')}>
              <div className="min-h-0 flex-1 overflow-hidden rounded-2xl bg-panel shadow-[0_1px_2px_rgb(27_34_48/0.06),0_0_0_1px_var(--c-line)]">
                {current ? <CardPanel call={current} send={send} /> : <p className="p-5 text-[13px] text-fg-faint">{tr('Выберите вызов в очереди слева.')}</p>}
              </div>
              <div className="h-48 shrink-0 overflow-hidden rounded-2xl ring-1 ring-line 2xl:h-56">
                <MapView incidents={snap.incidents} zones={snap.zones} call={current} focus={current?.speechLoc ?? current?.gps ?? null} zoom={14} />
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
            <button onClick={() => setQr(false)} className="absolute right-3 top-3 rounded p-1 text-fg-faint hover:bg-hover hover:text-fg" aria-label={tr('Закрыть')}><X size={16} /></button>
            <div className="label">{tr('Демо-звонок')}</div>
            <h3 className="mt-1 text-lg font-semibold tracking-tight">{tr('Позвоните в 112 с телефона')}</h3>
            <p className="mt-1 text-[13px] text-fg-muted">{tr('Наведите камеру на код и нажмите кнопку вызова')}</p>
            <div className="mx-auto mt-5 w-fit rounded-lg bg-white p-3"><QRCodeSVG value={phoneUrl} size={200} /></div>
            <p className="num mt-4 text-xs text-fg-faint">{phoneUrl.replace(/^https?:\/\//, '')}</p>
          </div>
        </div>
      )}
    </div>
  )
}
