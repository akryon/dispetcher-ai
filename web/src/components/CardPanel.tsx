import { useEffect, useState } from 'react'
import { AlertTriangle, Check, CreditCard, GitMerge, MapPin, Pencil, ShieldAlert, Send } from 'lucide-react'
import type { Call } from '../lib/types'
import { CATEGORY, SERVICE, catName, svcName } from '../lib/types'
import { protocolFor } from '../lib/protocol'
import { Button } from './ui/kit'
import { pick, tr } from '../lib/i18n'

function Note({ tone, icon, children }: { tone: 'ok' | 'warn' | 'danger' | 'ai'; icon: React.ReactNode; children: React.ReactNode }) {
  const c = { ok: 'bg-ok/8 text-ok', warn: 'bg-p2/10 text-p2', danger: 'bg-p1/8 text-p1', ai: 'bg-ai/8 text-ai' }[tone]
  return <div className={`flex gap-2.5 rounded-xl px-3 py-2.5 text-[13px] ${c}`}><span className="mt-0.5 shrink-0">{icon}</span><div className="min-w-0 text-fg-muted">{children}</div></div>
}

// Карточка = протокол опроса: каждое поле либо заполнено ИИ, либо подсказывает, что спросить
export default function CardPanel({ call, send }: { call: Call; send: (m: Record<string, unknown>) => void }) {
  const c = call.card
  const done = call.status === 'confirmed' || Boolean(call.incidentId) || (call.status === 'closed' && (c?.category === 'info' || c?.category === 'silent'))
  const edit = (patch: Record<string, unknown>) => send({ type: 'card.edit', id: call.id, patch })
  const [addr, setAddr] = useState<string | null>(null)
  useEffect(() => setAddr(null), [call.id])

  if (!c) return (
    <div className="p-5">
      <div className="text-[13px] font-medium">{tr('Карточка происшествия')}</div>
      <div className="mt-4 space-y-3">{[70, 45, 85, 55].map((w, i) => <div key={i} className="h-3 animate-pulse rounded bg-raised" style={{ width: `${w}%` }} />)}</div>
      <p className="mt-5 text-[13px] text-fg-faint">{tr('Заполнится сама, как только звонящий начнёт говорить.')}</p>
    </div>
  )

  const cat = CATEGORY[c.category]
  const proto = protocolFor(call).filter((p) => p.key !== 'Точный адрес')
  const address = call.speechLoc?.name || c.address_text
  const info = c.category === 'info' || c.category === 'silent'
  const known = proto.filter((p) => p.a).length + (address || info ? 1 : 0)
  const total = proto.length + 1
  const toggleService = (s: number) => edit({ services: c.services.includes(s) ? c.services.filter((x) => x !== s) : [...c.services, s].sort() })

  return (
    <div className="flex h-full flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-4 pt-5">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2 text-[13px] font-medium"><span className="size-2 rounded-full" style={{ background: cat?.color }} />{catName(c.category)}</span>
          <span className="text-xs text-fg-faint">{tr('ИИ уверен на')} <span className="num">{Math.round((c.confidence ?? 0) * 100)}%</span></span>
        </div>
        <p className="mt-2 text-[13px] leading-relaxed text-fg-muted">{pick(c, 'summary')}</p>

        {!info && (
          <div className="mt-4">
            <div className="mb-1.5 text-xs text-fg-faint">{tr('Приоритет')}</div>
            <div className="grid grid-cols-3 gap-1 rounded-xl bg-raised p-1" role="radiogroup" aria-label={tr('Приоритет')}>
              {[1, 2, 3].map((p) => {
                const on = c.priority === p
                return (
                  <button key={p} role="radio" aria-checked={on} disabled={done} onClick={() => edit({ priority: p })}
                    className={`h-8 whitespace-nowrap rounded-lg text-[13px] font-medium transition-all ${on ? (p === 1 ? 'bg-accent text-white shadow-sm' : 'bg-panel text-fg shadow-sm') : 'text-fg-faint hover:text-fg-muted'}`}>
                    {on && p === 2 && <span className="mr-1.5 inline-block size-1.5 rounded-full bg-p2 align-middle" />}
                    {p === 1 ? tr('Угроза жизни') : p === 2 ? tr('Срочно') : tr('Не срочно')}
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {!info && (
          <div className="mt-4 rounded-xl border border-line p-3">
            <div className="flex items-center gap-1.5 text-xs text-fg-faint"><MapPin size={12} />{tr('Адрес')}</div>
            {addr === null ? (
              <button disabled={done} onClick={() => setAddr(c.address_text || address || '')} className="group mt-1 flex w-full items-start justify-between gap-2 text-left">
                <span className={`text-[15px] font-medium ${address ? 'text-fg' : 'text-p1'}`}>{address || tr('Не назван — спросите адрес')}</span>
                {!done && <Pencil size={13} className="mt-1 shrink-0 text-fg-faint opacity-60 group-hover:opacity-100" />}
              </button>
            ) : (
              <form onSubmit={(e) => { e.preventDefault(); edit({ address_text: addr }); setAddr(null) }} className="mt-1 flex gap-1.5">
                <input autoFocus value={addr} onChange={(e) => setAddr(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && setAddr(null)} aria-label={tr('Адрес')}
                  className="h-8 min-w-0 flex-1 rounded-lg bg-raised px-2.5 text-sm outline-none ring-1 ring-info/50" />
                <Button size="sm" tone="primary" className="!h-8" aria-label={tr('Сохранить адрес')}><Check size={13} /></Button>
              </form>
            )}
            {call.locCheck && <div className={`mt-1 text-xs ${call.locCheck.status === 'match' ? 'text-ok' : 'text-p2'}`}>{call.locCheck.status === 'match' ? tr('✓ совпадает с GPS телефона ({n} м)', { n: call.locCheck.distance }) : tr('Расходится с GPS на {n} км — уточните', { n: (call.locCheck.distance / 1000).toFixed(1) })}</div>}
          </div>
        )}

        <div className="mt-4">
          <div className="mb-1 flex items-center justify-between text-xs text-fg-faint">
            <span>{info ? tr('Проверка вызова') : tr('Что известно')}</span><span className="num">{tr('{a} из {b}', { a: known, b: total })}</span>
          </div>
          <ul className="divide-y divide-line">
            {proto.map((p) => (
              <li key={p.key} className="flex items-baseline justify-between gap-3 py-2 text-[13px]">
                <span className="shrink-0 text-fg-muted">{p.q}</span>
                {p.a ? <span className="min-w-0 truncate text-right font-medium text-fg" title={String(p.a)}>{String(p.a)}</span> : <span className="shrink-0 rounded-full bg-raised px-2 py-0.5 text-xs text-fg-faint">{tr('спросить')}</span>}
              </li>
            ))}
          </ul>
        </div>

        {!info && (
          <div className="mt-4">
            <div className="mb-1.5 text-xs text-fg-faint">{tr('Службы')}</div>
            <div className="flex flex-wrap gap-1.5">
              {[101, 102, 103, 104].map((s) => {
                const on = c.services.includes(s)
                return (
                  <button key={s} disabled={done} onClick={() => toggleService(s)} aria-pressed={on}
                    className={`flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[13px] transition-colors ${on ? 'bg-nav text-nav-fg' : 'text-fg-faint ring-1 ring-line hover:text-fg-muted'}`}>
                    <span className="num font-semibold">{SERVICE[s].short}</span>{svcName(s)}
                  </button>
                )
              })}
            </div>
          </div>
        )}

        <div className="mt-4 space-y-2 empty:hidden">
          {call.flags.includes('manip') && <Note tone="danger" icon={<ShieldAlert size={15} />}>{tr('Звонящий пытался командовать ИИ. Команда проигнорирована, приоритет определён по фактам.')}</Note>}
          {c.category === 'cyber_fraud' && c.cyber && (
            <Note tone="ai" icon={<CreditCard size={15} />}>
              {c.cyber.cards?.length ? <>{tr('Карта получателя')} <span className="num font-medium text-fg">{c.cyber.cards.join(', ')}</span></> : tr('Карта получателя ещё не названа')}
              {c.cyber.amount && <> · {c.cyber.amount}</>}{tr('. После передачи банку уйдёт запрос на блокировку.')}
            </Note>
          )}
          {call.duplicateOf && !done && (
            <Note tone="warn" icon={<GitMerge size={15} />}>
              {tr('Похоже на открытое происшествие')} <span className="num font-medium text-fg">{call.duplicateOf.incidentId}</span> «{call.duplicateOf.title}», <span className="num">{call.duplicateOf.distance} м</span>.
              <div className="mt-2"><Button size="sm" onClick={() => send({ type: 'call.merge', id: call.id, incidentId: call.duplicateOf!.incidentId })}>{tr('Объединить')}</Button></div>
            </Note>
          )}
          {!done && call.status === 'closed' && <Note tone="warn" icon={<AlertTriangle size={15} />}>{tr('Звонящий положил трубку. Проверьте карточку и передайте службам.')}</Note>}
        </div>
      </div>

      <div className="shrink-0 border-t border-line p-4">
        {!done ? (
          info ? <p className="py-2 text-center text-[13px] text-fg-faint">{tr('Справочный звонок, выезд не нужен')}</p>
            : <Button tone="danger" size="lg" className="w-full !rounded-xl" onClick={() => send({ type: 'call.confirm', id: call.id })}><Send size={16} />{call.duplicateOf ? tr('Объединить и передать') : tr('Передать службам')}</Button>
        ) : (
          <div className="flex h-11 items-center justify-center gap-2 rounded-xl bg-ok/10 text-sm font-medium text-ok"><Check size={16} />{call.incidentId ? <>{tr('Передано службам')} · <span className="num">{call.incidentId}</span></> : tr('Справка дана, звонок закрыт')}</div>
        )}
      </div>
    </div>
  )
}
