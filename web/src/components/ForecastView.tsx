import { useEffect, useState } from 'react'
import { api } from '../lib/live'
import { Empty, Panel } from './ui/kit'
import { getLang, tr } from '../lib/i18n'

type Hour = { h: number; calls: number; low: number; high: number; agentsNow: number; agentsAI: number }
type Forecast = {
  date: string; total: number; peak: { h: number; calls: number; agents: number; agentsAI: number }
  hours: Hour[]; districts: { name: string; calls: number; change: number }[]
  savings: { operatorHoursNow: number; operatorHoursAI: number; percent: number }
  assumptions: { ahtNow: number; ahtAI: number; aiShare: number; serviceLevel: string; model: string }
  historyDays: number
}

function Stat({ k, v, sub, accent }: { k: string; v: string | number; sub?: string; accent?: string }) {
  return (
    <div className="px-5 py-4">
      <div className="label">{k}</div>
      <div className={`num mt-1 text-[28px] font-medium leading-none tracking-tight ${accent ?? ''}`}>{v}</div>
      {sub && <div className="mt-1.5 text-xs text-fg-faint">{sub}</div>}
    </div>
  )
}

// Нагрузка по часам: столбики — прогноз звонков, ступени — нужное число операторов
function HourChart({ hours }: { hours: Hour[] }) {
  const [hover, setHover] = useState<number | null>(null)
  const W = 960, H = 260, L = 36, R = 40, T = 16, B = 28
  const maxC = Math.max(...hours.map((h) => h.high)) * 1.08
  const maxA = Math.max(...hours.map((h) => h.agentsNow)) + 2
  const bw = (W - L - R) / 24
  const y = (v: number) => T + (H - T - B) * (1 - v / maxC)
  const ya = (v: number) => T + (H - T - B) * (1 - v / maxA)
  const step = (key: 'agentsNow' | 'agentsAI') => hours.map((h, i) => `${i ? 'L' : 'M'}${L + i * bw},${ya(h[key])} L${L + (i + 1) * bw},${ya(h[key])}`).join(' ')
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round((maxC * t) / 10) * 10)
  const hv = hover !== null ? hours[hover] : null
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={tr('Прогноз звонков и операторов по часам')} onMouseLeave={() => setHover(null)}>
        {ticks.map((t) => <g key={t}><line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="var(--c-line)" /><text x={L - 8} y={y(t) + 4} textAnchor="end" className="fill-fg-faint" fontSize="10" fontFamily="var(--font-mono)">{t}</text></g>)}
        {hours.map((h, i) => (
          <g key={h.h} onMouseEnter={() => setHover(i)}>
            <rect x={L + i * bw} y={T} width={bw} height={H - T - B} fill={hover === i ? 'var(--c-hover)' : 'transparent'} />
            <rect x={L + i * bw + bw * 0.2} y={y(h.calls)} width={bw * 0.6} height={H - B - y(h.calls)} rx="2" fill={hover === i ? 'var(--c-fg-faint)' : 'var(--c-bar)'} />
            {h.h % 3 === 0 && <text x={L + i * bw + bw / 2} y={H - 10} textAnchor="middle" className="fill-fg-faint" fontSize="10" fontFamily="var(--font-mono)">{String(h.h).padStart(2, '0')}</text>}
          </g>
        ))}
        <path d={step('agentsNow')} fill="none" stroke="var(--c-p2)" strokeWidth="2" />
        <path d={step('agentsAI')} fill="none" stroke="var(--c-ai)" strokeWidth="2" />
        <text x={W - R + 6} y={ya(hours[23].agentsNow) + 4} fontSize="10" className="fill-p2" fontFamily="var(--font-mono)">{hours[23].agentsNow}</text>
        <text x={W - R + 6} y={ya(hours[23].agentsAI) + 4} fontSize="10" className="fill-ai" fontFamily="var(--font-mono)">{hours[23].agentsAI}</text>
      </svg>
      {hv && (
        <div className="pointer-events-none absolute top-2 rounded-md border border-line-strong bg-raised px-3 py-2 text-xs shadow-xl" style={{ left: `${Math.min(80, ((L + hover! * bw) / W) * 100)}%` }}>
          <div className="num mb-1 text-fg">{String(hv.h).padStart(2, '0')}:00–{String(hv.h + 1).padStart(2, '0')}:00</div>
          <div className="text-fg-muted">{tr('Звонков')} <span className="num text-fg">{hv.calls}</span> <span className="num text-fg-faint">({hv.low}–{hv.high})</span></div>
          <div className="text-p2">{tr('Операторов сейчас')} <span className="num">{hv.agentsNow}</span></div>
          <div className="text-ai">{tr('с Dispetcher AI')} <span className="num">{hv.agentsAI}</span></div>
        </div>
      )}
    </div>
  )
}

export default function ForecastView() {
  const [f, setF] = useState<Forecast | null>(null)
  const [err, setErr] = useState(false)
  useEffect(() => { api<Forecast>('/api/forecast').then(setF).catch(() => setErr(true)) }, [])
  if (err) return <Empty title={tr('Прогноз не загрузился')} hint={tr('Проверьте связь с сервером и обновите страницу.')} />
  if (!f) return <div className="grid grid-cols-4 gap-px p-6">{[0, 1, 2, 3].map((i) => <div key={i} className="h-20 animate-pulse rounded bg-raised" />)}</div>
  const maxD = Math.max(...f.districts.map((d) => d.calls))
  const date = new Date(f.date).toLocaleDateString(getLang() === 'uz' ? 'uz-Latn-UZ' : 'ru-RU', { day: 'numeric', month: 'long', weekday: 'long' })

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-[1400px] px-6 py-5">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h1 className="text-xl font-semibold tracking-tight">{tr('Прогноз нагрузки на завтра')}</h1>
            <p className="mt-0.5 text-[13px] text-fg-muted">{tr('Ташкент · {d} · по истории за {n} дней', { d: date, n: f.historyDays })}</p>
          </div>
          <p className="max-w-md text-right text-xs text-fg-faint">{tr('Цель: {a}. Модель: {b}.', { a: tr(f.assumptions.serviceLevel), b: tr(f.assumptions.model) })}</p>
        </div>

        <div className="grid grid-cols-2 divide-line border border-line bg-panel md:grid-cols-4 md:divide-x">
          <Stat k={tr('Звонков за сутки')} v={f.total.toLocaleString('ru-RU')} sub={tr('±10% с вероятностью 80%')} />
          <Stat k={tr('Пик')} v={`${String(f.peak.h).padStart(2, '0')}:00`} sub={tr('{n} звонков в час', { n: f.peak.calls })} />
          <Stat k={tr('Операторов в пик')} v={`${f.peak.agents} → ${f.peak.agentsAI}`} sub={tr('сейчас → с Dispetcher AI')} accent="text-fg" />
          <Stat k={tr('Экономия смены')} v={`−${f.savings.percent}%`} sub={tr('{a} → {b} операторо-часов', { a: f.savings.operatorHoursNow, b: f.savings.operatorHoursAI })} accent="text-ai" />
        </div>

        <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
          <Panel title={tr('Звонки и операторы по часам')} className="border" right={
            <div className="flex items-center gap-4 text-xs text-fg-muted">
              <span className="flex items-center gap-1.5"><span className="h-2.5 w-2 rounded-sm bg-bar" />{tr('звонки')}</span>
              <span className="flex items-center gap-1.5"><span className="h-0.5 w-3 bg-p2" />{tr('операторов нужно сейчас')}</span>
              <span className="flex items-center gap-1.5"><span className="h-0.5 w-3 bg-ai" />{tr('с Dispetcher AI')}</span>
            </div>}>
            <div className="px-3 pb-2 pt-3"><HourChart hours={f.hours} /></div>
          </Panel>

          <Panel title={tr('Районы: ожидаемые звонки')} className="border">
            <ul className="px-4 py-2">
              {f.districts.map((d) => (
                <li key={d.name} className="grid grid-cols-[110px_1fr_44px_40px] items-center gap-2 py-1.5 text-[13px]">
                  <span className="truncate text-fg-muted">{d.name}</span>
                  <span className="h-1.5 rounded-full bg-raised"><span className="block h-full rounded-full bg-fg-faint" style={{ width: `${(d.calls / maxD) * 100}%` }} /></span>
                  <span className="num text-right">{d.calls}</span>
                  <span className={`num text-right text-xs ${d.change > 5 ? 'text-p2' : d.change < -5 ? 'text-ok' : 'text-fg-faint'}`}>{d.change > 0 ? '+' : ''}{d.change}%</span>
                </li>
              ))}
            </ul>
          </Panel>
        </div>

        <div className="mt-4 grid gap-px border border-line bg-line text-[13px] md:grid-cols-3">
          {[
            [tr('Откуда экономия'), tr('ИИ-линия закрывает справочные звонки (~{p}% потока, по данным МВД это 701 тыс. из 3,8 млн за 9 месяцев), а автозаполнение карточки сокращает обработку вызова с {a} до {b} секунд.', { p: Math.round(f.assumptions.aiShare * 100), a: f.assumptions.ahtNow, b: f.assumptions.ahtAI })],
            [tr('Как считается'), tr('Число операторов на каждый час — по формуле Erlang C, стандартной для колл-центров и служб 112: сколько людей нужно, чтобы 90% звонков были приняты за 10 секунд.')],
            [tr('В пилоте'), tr('Синтетическая история заменяется реальной из ситуационного центра; модель переобучается каждую ночь и учитывает праздники, погоду и массовые мероприятия.')],
          ].map(([k, v]) => <div key={k} className="bg-panel px-5 py-4"><div className="label mb-1.5">{k}</div><p className="leading-relaxed text-fg-muted">{v}</p></div>)}
        </div>
      </div>
    </div>
  )
}
