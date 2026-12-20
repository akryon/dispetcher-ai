import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowUp, Bot, CornerDownLeft, Headset, MapPin, PhoneOff, Satellite } from 'lucide-react'
import type { Call } from '../lib/types'
import { fmtDur, useNow } from '../lib/live'
import { Button } from './ui/kit'
import CallInsights from './CallInsights'

const SOURCE: Record<string, string> = { demo: 'демо-сценарий', 'web-phone': 'веб-телефон', sip: 'телефонная линия' }

// Слова, которые подсвечиваются в расшифровке: оператор видит главное, не читая всё
const DANGER = /(qon\w*|yiqil\w*|pichoq\w*|yong‘?in\w*|yonyapti|yonmoqda|nafas\w*|hushi\w*|o‘q|qurol\w*|gaz hidi|urib ketdi|avariya\w*|кров\w*|нож\w*|пожар\w*|гори\w*|не дыш\w*|без сознания|оруж\w*|запах газа|сбил\w*|авари\w*|ДТП)/gi
const PLACE = /((?:\b[A-ZА-Я][\w‘'ʻ-]+\s)?\d+[-\s](?:kvartal\w*|uy\w*|dom|мавзе|квартал\w*|дом\w*)|\b[A-ZА-ЯЎҚҒҲ][\w‘'ʻ-]+\s(?:viloyati|tumani|shahri|ko‘chasi|mahallasi|kvartali|район\w*|улиц\w*|област\w*)|\b(?:ko‘chasi|mahallasi|kvartal|dom|uy)\s?\d+[\w/-]*)/g

function highlight(text: string): ReactNode[] {
  const out: ReactNode[] = []
  const marks: { s: number; e: number; kind: 'd' | 'p' }[] = []
  for (const m of text.matchAll(DANGER)) marks.push({ s: m.index!, e: m.index! + m[0].length, kind: 'd' })
  for (const m of text.matchAll(PLACE)) if (!marks.some((x) => m.index! < x.e && m.index! + m[0].length > x.s)) marks.push({ s: m.index!, e: m.index! + m[0].length, kind: 'p' })
  marks.sort((a, b) => a.s - b.s)
  let i = 0
  marks.forEach((m, k) => {
    if (m.s > i) out.push(text.slice(i, m.s))
    out.push(<mark key={k} className={`rounded-sm bg-transparent px-0.5 font-medium ${m.kind === 'd' ? 'text-p1 shadow-[inset_0_-2px_0_color-mix(in_srgb,var(--c-p1)_45%,transparent)]' : 'text-ai shadow-[inset_0_-2px_0_color-mix(in_srgb,var(--c-ai)_40%,transparent)]'}`}>{text.slice(m.s, m.e)}</mark>)
    i = m.e
  })
  if (i < text.length) out.push(text.slice(i))
  return out
}

// Готовность карточки: что, где, кто, опасность
function readiness(call: Call) {
  const c = call.card
  return [
    { k: 'Что', ok: Boolean(c && c.category !== 'other'), v: c?.title },
    { k: 'Где', ok: Boolean(call.speechLoc || c?.address_text), v: call.speechLoc?.name || c?.address_text },
    { k: 'Кто', ok: Boolean(c?.victims && (c.victims.count || c.victims.conscious || c.victims.age)), v: c?.victims?.count ? `${c.victims.count} чел.` : undefined },
    { k: 'Опасность', ok: Boolean(c && (c.weapons || (c.danger_signals?.length ?? 0) > 0)), v: c?.weapons ? 'оружие' : c?.danger_signals?.[0], warn: Boolean(c?.weapons || c?.danger_signals?.length) },
  ]
}

const WHO: Record<string, { label: string; cls: string; icon?: ReactNode }> = {
  caller: { label: 'Звонящий', cls: 'text-fg' },
  ai: { label: 'ИИ-линия', cls: 'text-ai', icon: <Bot size={12} /> },
  operator: { label: 'Оператор', cls: 'text-info', icon: <Headset size={12} /> },
}

export default function CallPanel({ call, send }: { call: Call; send: (m: Record<string, unknown>) => void }) {
  const now = useNow()
  const [text, setText] = useState('')
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => { box.current?.scrollTo({ top: box.current.scrollHeight, behavior: 'smooth' }) }, [call.transcript.length, call.partial])

  const say = (t: string) => { if (t.trim()) { send({ type: 'operator.say', id: call.id, text: t }); setText('') } }
  const q = call.card ? (call.lang === 'ru' ? call.card.next_question_ru : call.card.next_question_caller_lang || call.card.next_question_ru) : null
  const live = call.status === 'active' || call.status === 'ai' || call.status === 'ringing'
  const ready = readiness(call)
  const start = call.startedAt

  return (
    <div className="flex h-full flex-col">
      {/* Шапка вызова */}
      <header className="flex shrink-0 flex-wrap items-center gap-x-5 gap-y-2 border-b border-line px-6 py-3.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <h1 className="text-[17px] font-semibold tracking-tight">Вызов <span className="num">№{call.id}</span></h1>
            {live && <span className={`rounded px-1.5 py-0.5 text-[11px] font-medium ${call.status === 'ai' ? 'bg-ai/12 text-ai' : call.status === 'ringing' ? 'bg-p1/15 text-p1' : 'bg-info/12 text-info'}`}>
              {call.status === 'ai' ? 'отвечает ИИ' : call.status === 'ringing' ? 'ждёт оператора' : 'на линии'}
            </span>}
            {!live && <span className="rounded bg-raised px-1.5 py-0.5 text-[11px] text-fg-faint">{call.status === 'confirmed' ? 'передан службам' : call.closedBy === 'ai' ? 'закрыт ИИ' : 'завершён'}</span>}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-fg-faint">
            <span className="num">{call.phone}</span><span>·</span>
            <span>{call.lang === 'ru' ? 'русский' : 'oʻzbekcha'}</span><span>·</span>
            <span>{SOURCE[call.source] ?? call.source}</span>
            {call.gps && <><span>·</span><span className="flex items-center gap-1 text-fg-muted"><Satellite size={11} />GPS ±{call.gps.accuracy ?? '?'} м</span></>}
          </div>
        </div>
        <div className="ml-auto flex items-center gap-3">
          <span className={`num text-2xl font-medium tabular-nums ${live ? 'text-fg' : 'text-fg-faint'}`}>{fmtDur((call.endedAt ?? now) - start)}</span>
          {(call.status === 'ringing' || call.status === 'ai') && (
            <Button tone="primary" onClick={() => send({ type: 'call.answer', id: call.id })}><Headset size={15} />{call.status === 'ai' ? 'Перехватить у ИИ' : 'Принять вызов'}</Button>
          )}
          {call.status === 'active' && <Button onClick={() => send({ type: 'call.end.operator', id: call.id })}><PhoneOff size={15} />Завершить</Button>}
        </div>
      </header>

      {/* Шкала готовности карточки */}
      <div className="grid shrink-0 grid-cols-4 border-b border-line">
        {ready.map((r, i) => (
          <div key={r.k} className={`min-w-0 px-6 py-2.5 ${i ? 'border-l border-line' : ''}`}>
            <div className="flex items-center gap-1.5">
              <span className={`size-1.5 rounded-full ${r.ok ? (r.warn ? 'bg-p1' : 'bg-ok') : 'bg-fg-faint/40'}`} />
              <span className="label">{r.k}</span>
            </div>
            <div className={`mt-0.5 truncate text-[13px] ${r.ok ? (r.warn ? 'text-p1' : 'text-fg') : 'text-fg-faint'}`}>{r.ok ? r.v || 'есть' : 'не известно'}</div>
          </div>
        ))}
      </div>

      <div className="flex min-h-0 flex-1">
      {/* Расшифровка разговора: как журнал, а не чат */}
      <div ref={box} className="min-h-0 min-w-0 flex-1 overflow-y-auto px-6 py-4">
        {call.transcript.length === 0 && !call.partial && <p className="py-6 text-sm text-fg-faint">Ждём первую фразу звонящего…</p>}
        <ol className="space-y-0.5">
          {call.transcript.map((l, i) => {
            const w = WHO[l.role]
            const minor = l.filler || l.hold
            if (minor) return (
              <li key={i} className="rise grid grid-cols-[52px_84px_1fr] gap-3 py-0.5 text-xs text-fg-faint">
                <span className="num">{fmtDur(l.t - start)}</span><span>{w.label}</span><span className="italic">{l.text}</span>
              </li>
            )
            const sound = /^\s*\[.*\]\s*$/.test(l.text)
            return (
              <li key={i} className={`rise grid grid-cols-[52px_84px_1fr] gap-3 rounded-md py-1.5 ${l.role === 'caller' ? '' : ''}`}>
                <span className="num pt-[3px] text-xs text-fg-faint">{fmtDur(l.t - start)}</span>
                <span className={`flex items-start gap-1 whitespace-nowrap pt-[3px] text-xs font-medium ${w.cls}`}>{w.icon}{w.label}</span>
                <span className={`text-[15px] leading-relaxed ${sound ? 'italic text-p2' : l.role === 'caller' ? 'text-fg' : 'text-fg-muted'}`}>
                  {l.role === 'caller' ? highlight(l.text) : l.text}
                </span>
              </li>
            )
          })}
          {call.partial && live && (
            <li className="grid grid-cols-[52px_84px_1fr] gap-3 py-1.5">
              <span className="num pt-[3px] text-xs text-fg-faint">{fmtDur(now - start)}</span>
              <span className="flex items-center gap-1.5 pt-[2px] text-xs font-medium text-fg-muted"><span className="eq text-fg-muted"><span /><span /><span /></span></span>
              <span className="text-[15px] leading-relaxed text-fg-faint">{call.partial}</span>
            </li>
          )}
        </ol>
      </div>
      <aside className="hidden w-[260px] shrink-0 border-l border-line bg-panel/60 xl:block" aria-label="Протокол и ход обработки"><CallInsights call={call} /></aside>
      </div>

      {live && (
        <footer className="shrink-0 space-y-2 border-t border-line px-6 py-3">
          {q && (
            <button onClick={() => say(q)} className="group flex w-full items-center gap-3 rounded-md border border-ai/30 bg-ai/[0.06] px-3 py-2 text-left transition-colors hover:bg-ai/10">
              <span className="label !text-ai">Спросить</span>
              <span className="min-w-0 flex-1 text-sm text-fg">{q}</span>
              <span className="flex items-center gap-1 text-xs text-fg-faint group-hover:text-ai"><CornerDownLeft size={13} />задать</span>
            </button>
          )}
          <form onSubmit={(e) => { e.preventDefault(); say(text) }} className="flex gap-2">
            <input value={text} onChange={(e) => setText(e.target.value)} aria-label="Реплика оператора" placeholder="Напишите реплику звонящему — она будет озвучена"
              className="h-9 flex-1 rounded-md bg-raised px-3 text-sm outline-none ring-1 ring-line-strong placeholder:text-fg-faint focus:ring-info/60" />
            <Button tone="default" className="!h-9 !w-9 !px-0" aria-label="Отправить"><ArrowUp size={16} /></Button>
          </form>
        </footer>
      )}
      {!live && call.speechLoc && (
        <footer className="flex shrink-0 items-center gap-2 border-t border-line px-6 py-3 text-xs text-fg-faint"><MapPin size={13} />{call.speechLoc.name}</footer>
      )}
    </div>
  )
}
