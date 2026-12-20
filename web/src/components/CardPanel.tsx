import { AlertTriangle, CheckCircle2, CreditCard, Link2, MapPinned, ShieldAlert, Sparkles, Send } from 'lucide-react'
import type { Call } from '../lib/types'
import { CATEGORY, PRIORITY, SERVICE } from '../lib/types'

const yn = (v?: string) => (v === 'yes' ? 'да' : v === 'no' ? 'нет' : '—')

export default function CardPanel({ call, send }: { call: Call; send: (m: Record<string, unknown>) => void }) {
  const c = call.card
  // Карточку можно передать службам, даже если звонящий уже положил трубку
  const done = call.status === 'confirmed' || Boolean(call.incidentId) || (call.status === 'closed' && call.card?.category === 'info')
  const edit = (patch: Record<string, unknown>) => send({ type: 'card.edit', id: call.id, patch })

  if (!c) return (
    <div className="grid h-full place-items-center rounded-xl bg-ink-850 p-6 text-center text-sm text-slate-400 ring-1 ring-white/5">
      <div><Sparkles className="mx-auto mb-2 text-violet-300" />Карточка заполнится автоматически, как только звонящий заговорит</div>
    </div>
  )

  const toggleService = (s: number) => edit({ services: c.services.includes(s) ? c.services.filter((x) => x !== s) : [...c.services, s].sort() })

  return (
    <div className="space-y-3">
      <div className="rounded-xl bg-ink-850 p-4 ring-1 ring-white/5">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-sm font-medium text-slate-300"><Sparkles size={15} className="text-violet-300" />Карточка вызова</h3>
          <span className="rounded bg-violet-500/15 px-2 py-0.5 text-[11px] text-violet-200">{c.engine === 'claude' ? 'Claude' : 'Резервный режим'} · {Math.round((c.confidence ?? 0) * 100)}%</span>
        </div>

        <div className="mb-3 flex items-center gap-2">
          <span className="size-3 rounded-full" style={{ background: CATEGORY[c.category]?.color }} />
          <span className="text-lg font-medium leading-tight">{c.title}</span>
        </div>
        <p className="mb-3 text-sm text-slate-300">{c.summary}</p>

        <dl className="grid grid-cols-[110px_1fr] gap-x-3 gap-y-2 text-sm">
          <dt className="text-slate-400">Тип</dt><dd>{CATEGORY[c.category]?.ru ?? c.category}</dd>
          <dt className="text-slate-400">Адрес</dt><dd>{call.speechLoc?.name || c.address_text || <span className="text-slate-500">не назван</span>}</dd>
          {c.district && <><dt className="text-slate-400">Район</dt><dd>{c.district}</dd></>}
          {c.victims && (c.victims.count || c.victims.conscious || c.victims.age) && <>
            <dt className="text-slate-400">Пострадавшие</dt>
            <dd>{c.victims.count ?? '?'} чел.{c.victims.age ? `, ${c.victims.age}` : ''} · сознание: {yn(c.victims.conscious)} · дыхание: {yn(c.victims.breathing)}</dd>
          </>}
          {c.weapons && <><dt className="text-slate-400">Оружие</dt><dd className="font-medium text-rose-300">Да</dd></>}
          <dt className="text-slate-400">Приоритет</dt>
          <dd className="flex gap-1.5">
            {[1, 2, 3].map((p) => (
              <button key={p} disabled={done} onClick={() => edit({ priority: p })}
                className={`rounded-md px-2 py-0.5 text-xs font-medium transition ${c.priority === p ? PRIORITY[p].cls : 'bg-white/5 text-slate-400 hover:bg-white/10'}`}>{PRIORITY[p].ru}</button>
            ))}
          </dd>
          <dt className="text-slate-400">Службы</dt>
          <dd className="flex flex-wrap gap-1.5">
            {[101, 102, 103, 104].map((s) => (
              <button key={s} disabled={done} onClick={() => toggleService(s)}
                className={`rounded-md px-2 py-0.5 text-xs ring-1 transition ${c.services.includes(s) ? SERVICE[s].cls : 'bg-transparent text-slate-500 ring-white/10 hover:text-slate-300'}`}>{SERVICE[s].ru}</button>
            ))}
          </dd>
        </dl>

        {c.danger_signals && c.danger_signals.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {c.danger_signals.map((d) => <span key={d} className="rounded-md bg-rose-500/15 px-2 py-0.5 text-xs text-rose-200 ring-1 ring-rose-400/30">{d}</span>)}
          </div>
        )}
      </div>

      {call.locCheck && (
        <div className={`flex items-start gap-2.5 rounded-xl p-3 text-sm ring-1 ${call.locCheck.status === 'match' ? 'bg-emerald-500/10 text-emerald-100 ring-emerald-400/30' : 'bg-amber-500/10 text-amber-100 ring-amber-400/30'}`}>
          <MapPinned size={17} className="mt-0.5 shrink-0" />
          {call.locCheck.status === 'match'
            ? <span>Адрес из речи совпадает с геолокацией звонящего ({call.locCheck.distance} м)</span>
            : <span>Расхождение {(call.locCheck.distance / 1000).toFixed(1)} км между адресом из речи и геолокацией. Уточните адрес.</span>}
        </div>
      )}

      {call.flags.includes('manip') && (
        <div className="flex items-start gap-2.5 rounded-xl bg-rose-500/10 p-3 text-sm text-rose-100 ring-1 ring-rose-400/40">
          <ShieldAlert size={17} className="mt-0.5 shrink-0 text-rose-300" />
          <span>Звонящий пытался давать команды системе. ИИ это проигнорировал, приоритет определён по фактам. Событие записано в журнал безопасности.</span>
        </div>
      )}

      {c.category === 'cyber_fraud' && c.cyber && (
        <div className="rounded-xl bg-cyan-500/10 p-3 text-sm ring-1 ring-cyan-400/30">
          <div className="mb-1.5 flex items-center gap-2 font-medium text-cyan-200"><CreditCard size={16} />Кибермошенничество</div>
          {c.cyber.cards?.length ? <p>Карта получателя: <span className="font-mono">{c.cyber.cards.join(', ')}</span></p> : <p className="text-slate-400">Номер карты получателя ещё не назван</p>}
          {c.cyber.amount && <p>Сумма: {c.cyber.amount}</p>}
          <p className="mt-1.5 text-xs text-cyan-200/80">При подтверждении будет сформирован запрос на блокировку карты</p>
        </div>
      )}

      {call.duplicateOf && !done && (
        <div className="rounded-xl bg-violet-500/10 p-3 text-sm ring-1 ring-violet-400/40">
          <div className="mb-1 flex items-center gap-2 font-medium text-violet-200"><Link2 size={16} />Похоже на уже открытое происшествие</div>
          <p className="text-violet-100">{call.duplicateOf.incidentId} · {call.duplicateOf.title} · {call.duplicateOf.distance} м отсюда</p>
          <button onClick={() => send({ type: 'call.merge', id: call.id, incidentId: call.duplicateOf!.incidentId })}
            className="mt-2 rounded-lg bg-violet-500 px-3 py-1.5 text-xs font-medium text-white hover:bg-violet-400">Объединить с {call.duplicateOf.incidentId}</button>
        </div>
      )}

      {!done && call.status === 'closed' && (
        <p className="flex items-center gap-1.5 text-xs text-amber-300"><AlertTriangle size={13} />Звонящий положил трубку. Проверьте карточку и передайте службам.</p>
      )}
      {!done ? (
        <button onClick={() => send({ type: 'call.confirm', id: call.id })} disabled={c.category === 'info'}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-rose-500 py-3 text-base font-medium text-white hover:bg-rose-400 disabled:opacity-40">
          <Send size={18} />{call.duplicateOf ? 'Подтвердить и объединить' : 'Подтвердить и передать службам'}
        </button>
      ) : (
        <div className="flex items-center justify-center gap-2 rounded-xl bg-emerald-500/10 py-3 text-sm text-emerald-200 ring-1 ring-emerald-400/30">
          <CheckCircle2 size={17} />{call.incidentId ? `Передано службам: ${call.incidentId}` : 'Справка дана, звонок завершён'}
        </div>
      )}
      {c.category === 'info' && !done && <p className="flex items-center gap-1.5 text-xs text-slate-400"><AlertTriangle size={13} />Справочный звонок, выезд не требуется</p>}
    </div>
  )
}
