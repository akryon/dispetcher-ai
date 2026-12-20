import { useEffect, useState } from 'react'
import { AlertTriangle, Check, CreditCard, GitMerge, MapPinned, Pencil, ShieldAlert, Send } from 'lucide-react'
import type { Call } from '../lib/types'
import { CATEGORY, SERVICE } from '../lib/types'
import { Button, Dot } from './ui/kit'

const yn = (v?: string) => (v === 'yes' ? 'да' : v === 'no' ? 'нет' : '—')

function Row({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[88px_1fr] items-baseline gap-3 border-b border-line py-2 last:border-0">
      <dt className="label">{k}</dt><dd className="min-w-0 text-[13px]">{children}</dd>
    </div>
  )
}

function Note({ tone, icon, children }: { tone: 'ok' | 'warn' | 'danger' | 'ai'; icon: React.ReactNode; children: React.ReactNode }) {
  const c = { ok: 'border-ok/30 text-ok', warn: 'border-p2/35 text-p2', danger: 'border-p1/40 text-p1', ai: 'border-ai/30 text-ai' }[tone]
  return (
    <div className={`flex gap-2.5 rounded-md border bg-canvas/40 px-3 py-2.5 text-[13px] ${c}`}>
      <span className="mt-0.5 shrink-0">{icon}</span><div className="min-w-0 text-fg-muted">{children}</div>
    </div>
  )
}

export default function CardPanel({ call, send }: { call: Call; send: (m: Record<string, unknown>) => void }) {
  const c = call.card
  const done = call.status === 'confirmed' || Boolean(call.incidentId) || (call.status === 'closed' && c?.category === 'info')
  const edit = (patch: Record<string, unknown>) => send({ type: 'card.edit', id: call.id, patch })
  const [addr, setAddr] = useState<string | null>(null)
  useEffect(() => setAddr(null), [call.id])

  if (!c) return (
    <div className="px-4 py-6">
      <div className="space-y-2">{[70, 45, 85, 55].map((w, i) => <div key={i} className="h-3 animate-pulse rounded bg-raised" style={{ width: `${w}%` }} />)}</div>
      <p className="mt-4 text-[13px] text-fg-faint">Карточка заполнится сама, как только звонящий начнёт говорить.</p>
    </div>
  )

  const cat = CATEGORY[c.category]
  const toggleService = (s: number) => edit({ services: c.services.includes(s) ? c.services.filter((x) => x !== s) : [...c.services, s].sort() })
  const address = call.speechLoc?.name || c.address_text

  return (
    <div className="flex flex-col">
      <div className="px-4 pb-3 pt-3.5">
        <div className="flex items-center gap-2 text-xs text-fg-faint">
          <Dot color={cat?.color ?? '#8c95a1'} /><span>{cat?.ru ?? c.category}</span>
          <span className="ml-auto num">{c.engine === 'claude' ? 'Claude' : 'правила'} · {Math.round((c.confidence ?? 0) * 100)}%</span>
        </div>
        <h2 className="mt-1.5 text-[17px] font-semibold leading-snug tracking-tight">{c.title}</h2>
        <p className="mt-1 text-[13px] leading-relaxed text-fg-muted">{c.summary}</p>
      </div>

      <dl className="border-t border-line px-4">
        <Row k="Приоритет">
          <div className="grid grid-cols-3 gap-1" role="radiogroup" aria-label="Приоритет">
            {[1, 2, 3].map((p) => {
              const on = c.priority === p
              const col = p === 1 ? 'var(--color-p1)' : p === 2 ? 'var(--color-p2)' : 'var(--color-p3)'
              return (
                <button key={p} role="radio" aria-checked={on} disabled={done} onClick={() => edit({ priority: p })}
                  className={`h-7 whitespace-nowrap rounded px-1 text-[11.5px] font-medium transition-colors ${on ? 'text-canvas' : 'text-fg-muted ring-1 ring-line-strong hover:text-fg'}`}
                  style={on ? { background: col } : undefined}>
                  {p === 1 ? 'Угроза жизни' : p === 2 ? 'Срочно' : 'Не срочно'}
                </button>
              )
            })}
          </div>
        </Row>
        <Row k="Адрес">
          {addr === null ? (
            <button disabled={done} onClick={() => setAddr(c.address_text || address || '')} className="group flex w-full items-start gap-2 text-left">
              <span className={address ? 'text-fg' : 'text-fg-faint'}>{address || 'не назван'}</span>
              {!done && <Pencil size={12} className="mt-1 shrink-0 text-fg-faint opacity-0 transition-opacity group-hover:opacity-100" />}
            </button>
          ) : (
            <form onSubmit={(e) => { e.preventDefault(); edit({ address_text: addr }); setAddr(null) }} className="flex gap-1.5">
              <input autoFocus value={addr} onChange={(e) => setAddr(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && setAddr(null)} aria-label="Адрес"
                className="h-7 min-w-0 flex-1 rounded bg-raised px-2 text-[13px] outline-none ring-1 ring-info/60" />
              <Button size="sm" tone="primary" aria-label="Сохранить адрес"><Check size={13} /></Button>
            </form>
          )}
        </Row>
        {c.district && <Row k="Район">{c.district}</Row>}
        {c.victims && (c.victims.count || c.victims.conscious || c.victims.age) && (
          <Row k="Пострадавшие">{c.victims.count ?? '?'} чел.{c.victims.age ? `, ${c.victims.age}` : ''} <span className="text-fg-faint">· сознание {yn(c.victims.conscious)} · дыхание {yn(c.victims.breathing)}</span></Row>
        )}
        {(c.weapons || (c.danger_signals?.length ?? 0) > 0) && (
          <Row k="Опасность">
            <div className="flex flex-wrap gap-1">
              {c.weapons && <span className="rounded bg-p1/15 px-1.5 py-0.5 text-xs font-medium text-p1">оружие</span>}
              {c.danger_signals?.map((d) => <span key={d} className="rounded bg-p1/10 px-1.5 py-0.5 text-xs text-p1/90">{d}</span>)}
            </div>
          </Row>
        )}
        <Row k="Службы">
          <div className="flex flex-wrap gap-1">
            {[101, 102, 103, 104].map((s) => {
              const on = c.services.includes(s)
              return (
                <button key={s} disabled={done} onClick={() => toggleService(s)} aria-pressed={on}
                  className={`flex h-7 items-center gap-1.5 rounded px-2 text-xs transition-colors ${on ? 'bg-fg/10 text-fg ring-1 ring-fg/25' : 'text-fg-faint ring-1 ring-line hover:text-fg-muted'}`}>
                  <span className="num font-medium">{SERVICE[s].short}</span>{SERVICE[s].ru}
                </button>
              )
            })}
          </div>
        </Row>
      </dl>

      <div className="space-y-2 px-4 pb-1 pt-2 empty:hidden">
        {call.locCheck && (call.locCheck.status === 'match'
          ? <Note tone="ok" icon={<MapPinned size={15} />}>Адрес из речи совпадает с GPS звонящего <span className="num">({call.locCheck.distance} м)</span></Note>
          : <Note tone="warn" icon={<MapPinned size={15} />}>Адрес из речи и GPS расходятся на <span className="num">{(call.locCheck.distance / 1000).toFixed(1)} км</span>. Уточните адрес.</Note>)}
        {call.flags.includes('manip') && <Note tone="danger" icon={<ShieldAlert size={15} />}>Звонящий пытался давать команды системе. ИИ это проигнорировал, приоритет определён по фактам. Записано в журнал безопасности.</Note>}
        {c.category === 'cyber_fraud' && c.cyber && (
          <Note tone="ai" icon={<CreditCard size={15} />}>
            {c.cyber.cards?.length ? <>Карта получателя <span className="num text-fg">{c.cyber.cards.join(', ')}</span></> : 'Номер карты получателя ещё не назван'}
            {c.cyber.amount && <> · сумма {c.cyber.amount}</>}
            <div className="mt-0.5 text-xs text-fg-faint">После подтверждения уйдёт запрос банку на блокировку карты</div>
          </Note>
        )}
        {call.duplicateOf && !done && (
          <Note tone="warn" icon={<GitMerge size={15} />}>
            Похоже на открытое происшествие <span className="num text-fg">{call.duplicateOf.incidentId}</span> «{call.duplicateOf.title}», <span className="num">{call.duplicateOf.distance} м</span> отсюда.
            <div className="mt-2"><Button size="sm" onClick={() => send({ type: 'call.merge', id: call.id, incidentId: call.duplicateOf!.incidentId })}>Объединить</Button></div>
          </Note>
        )}
        {!done && call.status === 'closed' && <Note tone="warn" icon={<AlertTriangle size={15} />}>Звонящий положил трубку. Проверьте карточку и передайте службам.</Note>}
      </div>

      {/* Кнопка передачи всегда видна, даже если карточка длинная */}
      <div className="sticky bottom-0 z-10 border-t border-line bg-panel px-4 py-3">
        {!done ? (
          c.category === 'info'
            ? <p className="text-center text-[13px] text-fg-faint">Справочный звонок, выезд не нужен</p>
            : <Button tone="danger" size="lg" className="w-full" onClick={() => send({ type: 'call.confirm', id: call.id })}>
                <Send size={16} />{call.duplicateOf ? 'Подтвердить и объединить' : 'Передать службам'}
              </Button>
        ) : (
          <div className="flex h-11 items-center justify-center gap-2 rounded-md bg-ok/10 text-sm font-medium text-ok"><Check size={16} />{call.incidentId ? <>Передано: <span className="num">{call.incidentId}</span></> : 'Справка дана'}</div>
        )}
      </div>
    </div>
  )
}
