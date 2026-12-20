import { useEffect, useState } from 'react'
import { ArrowRight, Lock } from 'lucide-react'
import { Button } from '../components/ui/kit'
import { tr, useLang } from '../lib/i18n'
import LangSwitch from '../components/LangSwitch'

export default function Login({ onLogin }: { onLogin: (token: string) => void }) {
  useLang()
  const [pwd, setPwd] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [demo, setDemo] = useState<string | null>(null)
  useEffect(() => { fetch('/api/health').then((r) => r.json()).then((h) => setDemo(h.demoAccess ?? null)).catch(() => {}) }, [])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true); setErr('')
    try {
      const r = await fetch('/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password: pwd }) })
      const d = await r.json()
      if (d.ok) onLogin(d.token); else setErr(tr(d.error || 'Не удалось войти'))
    } catch { setErr(tr('Сервер не отвечает. Бесплатный сервер может просыпаться до минуты, попробуйте ещё раз.')) }
    setBusy(false)
  }

  return (
    <div className="grid h-full lg:grid-cols-[1fr_480px]">
      {/* Левая часть: о чём продукт, без маркетинговых обещаний */}
      <div className="relative hidden flex-col justify-between overflow-hidden bg-nav p-10 text-nav-fg lg:flex">
        <div className="flex items-center gap-2.5">
          <span className="num grid h-7 place-items-center rounded-lg bg-accent px-2 text-[12px] font-bold text-white">112</span>
          <span className="text-[15px] font-semibold tracking-tight">Dispetcher <span className="font-normal text-nav-muted">AI</span></span>
        </div>
        <div className="max-w-lg">
          <h1 className="text-[34px] font-semibold leading-[1.15] tracking-tight">{tr('ИИ-напарник оператора экстренной линии')}</h1>
          <p className="mt-4 text-[15px] leading-relaxed text-nav-muted">{tr('Отвечает первым, когда все операторы заняты. Слушает разговор, сам заполняет карточку, находит адрес на карте и склеивает повторные звонки об одном происшествии.')}</p>
          <dl className="mt-10 grid grid-cols-3 gap-3">
            {[[tr('3,8 млн'), tr('звонков в 102 за 9 мес.')], ['18%', tr('справочные, не экстренные')], [tr('330 тыс.'), tr('молчащих звонков')]].map(([v, k]) => (
              <div key={k} className="rounded-xl bg-nav-2 px-4 py-3.5"><dd className="num text-2xl font-semibold">{v}</dd><dt className="mt-1 text-xs leading-snug text-nav-muted">{k}</dt></div>
            ))}
          </dl>
          <p className="mt-2 text-[11px] text-nav-muted">{tr('МВД Республики Узбекистан, январь–сентябрь 2023')}</p>
        </div>
        <p className="text-xs text-nav-muted">{tr('Jamoat xavfsizligi – 2026 · команда Dispetcher AI')}</p>
      </div>

      <div className="relative grid place-items-center bg-canvas px-6">
        <div className="absolute right-5 top-5"><LangSwitch /></div>
        <form onSubmit={submit} className="w-full max-w-[340px]">
          <div className="mb-8 lg:hidden"><span className="num rounded-[4px] border border-p1/60 px-1.5 py-0.5 text-[11px] font-semibold text-p1">112</span> <span className="ml-1 font-semibold">Dispetcher AI</span></div>
          <h2 className="text-xl font-semibold tracking-tight">{tr('Вход оператора')}</h2>
          <p className="mt-1 text-[13px] text-fg-muted">{tr('Пульт открыт только сотрудникам смены')}</p>

          <label className="label mt-8 block" htmlFor="pwd">{tr('Пароль')}</label>
          <div className="relative mt-2">
            <Lock size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-fg-faint" />
            <input id="pwd" type="password" autoFocus autoComplete="current-password" value={pwd} onChange={(e) => setPwd(e.target.value)}
              aria-invalid={Boolean(err)} aria-describedby={err ? 'err' : undefined}
              className="h-11 w-full rounded-xl bg-panel pl-9 pr-3 text-sm outline-none ring-1 ring-line-strong focus:ring-info/60" />
          </div>
          {err && <p id="err" role="alert" className="mt-2 text-[13px] text-p1">{err}</p>}
          <Button tone="danger" size="lg" className="mt-4 w-full !rounded-xl" disabled={busy || !pwd}>{busy ? tr('Проверяем…') : <>{tr('Войти')}<ArrowRight size={15} /></>}</Button>

          {demo && (
            <div className="mt-6 rounded-md border border-line px-3 py-2.5 text-[13px] text-fg-muted">
              {tr('Демо-доступ для жюри:')} <button type="button" onClick={() => setPwd(demo)} className="num text-fg underline decoration-fg-faint underline-offset-4 hover:decoration-fg">{demo}</button>
            </div>
          )}
          <p className="mt-6 text-xs text-fg-faint">{tr('Звонящему вход не нужен: страница вызова открывается по QR-коду,')} <a className="underline underline-offset-2 hover:text-fg-muted" href="/112">/112</a></p>
        </form>
      </div>
    </div>
  )
}
