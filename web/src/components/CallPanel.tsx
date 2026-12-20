import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowUp, Bot, Headset, PhoneOff, Sparkles } from 'lucide-react'
import type { Call } from '../lib/types'
import { fmtDur, useNow } from '../lib/live'
import { aiSteps } from '../lib/protocol'
import { Button } from './ui/kit'
import { pick, tr } from '../lib/i18n'

const SOURCE: Record<string, string> = { demo: 'демо', 'web-phone': 'веб-телефон', sip: 'телефонная линия' }

// Подсветка главного в речи звонящего: опасность и адреса
const DANGER = /(qon\w*|yiqil\w*|pichoq\w*|yong‘?in\w*|yonyapti|yonmoqda|nafas\w*|hushi\w*|qurol\w*|gaz hidi|urib ketdi|avariya\w*|tutqanoq|кров\w*|нож\w*|пожар\w*|гори\w*|не дыш\w*|без сознания|оруж\w*|запах газа|сбил\w*|авари\w*|ДТП)/gi
const PLACE = /((?:\b[A-ZА-Я][\w‘'ʻ-]+\s)?\d+[-\s](?:kvartal\w*|uy\w*|mavze|dom|квартал\w*|дом\w*)|\b[A-ZА-ЯЎҚҒҲ][\w‘'ʻ-]+\s(?:viloyati|tumani|shahri|ko‘chasi|mahallasi|kvartali|район\w*|улиц\w*|област\w*))/g

function highlight(text: string): ReactNode[] {
  const out: ReactNode[] = []
  const marks: { s: number; e: number; kind: 'd' | 'p' }[] = []
  for (const m of text.matchAll(DANGER)) marks.push({ s: m.index!, e: m.index! + m[0].length, kind: 'd' })
  for (const m of text.matchAll(PLACE)) if (!marks.some((x) => m.index! < x.e && m.index! + m[0].length > x.s)) marks.push({ s: m.index!, e: m.index! + m[0].length, kind: 'p' })
  marks.sort((a, b) => a.s - b.s)
  let i = 0
  marks.forEach((m, k) => {
    if (m.s > i) out.push(text.slice(i, m.s))
    out.push(<mark key={k} className={`rounded px-1 py-px ${m.kind === 'd' ? 'bg-p1/12 text-p1' : 'bg-info/10 text-info'}`}>{text.slice(m.s, m.e)}</mark>)
    i = m.e
  })
  if (i < text.length) out.push(text.slice(i))
  return out
}

const STATUS: Record<string, { t: string; cls: string }> = {
  ringing: { t: 'Ждёт оператора', cls: 'bg-accent text-white' },
  ai: { t: 'Отвечает ИИ', cls: 'bg-ai/12 text-ai' },
  active: { t: 'На линии', cls: 'bg-info/10 text-info' },
  confirmed: { t: 'Передан службам', cls: 'bg-ok/10 text-ok' },
  closed: { t: 'Завершён', cls: 'bg-hover text-fg-muted' },
}

export default function CallPanel({ call, send }: { call: Call; send: (m: Record<string, unknown>) => void }) {
  const now = useNow()
  const [text, setText] = useState('')
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => { box.current?.scrollTo({ top: box.current.scrollHeight, behavior: 'smooth' }) }, [call.transcript.length, call.partial])

  const say = (t: string) => { if (t.trim()) { send({ type: 'operator.say', id: call.id, text: t }); setText('') } }
  const q = call.card ? (call.lang === 'ru' ? call.card.next_question_ru : call.card.next_question_caller_lang || call.card.next_question_ru) : null
  const live = call.status === 'active' || call.status === 'ai' || call.status === 'ringing'
  const st = call.status === 'closed' && call.closedBy === 'ai' ? { t: 'Закрыт ИИ', cls: 'bg-ai/12 text-ai' } : STATUS[call.status]
  const steps = aiSteps(call)
  const lines = call.transcript.filter((l) => !l.filler && !l.hold)

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-2xl bg-panel shadow-[0_1px_2px_rgb(27_34_48/0.06),0_0_0_1px_var(--c-line)]">
      <header className="flex shrink-0 items-start gap-4 px-6 pb-4 pt-5">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2.5">
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${st.cls}`}>{tr(st.t)}</span>
            <span className="text-[13px] text-fg-faint">{tr('Вызов')} <span className="num">№{call.id}</span></span>
          </div>
          <h1 className="mt-2 truncate text-[22px] font-semibold leading-tight tracking-tight">{pick(call.card, 'title') || tr('Идёт разговор…')}</h1>
          <p className="mt-1 text-[13px] text-fg-faint"><span className="num">{call.phone}</span> · {call.lang === 'ru' ? tr('русский') : 'oʻzbekcha'} · {tr(SOURCE[call.source] ?? call.source)}</p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-2">
          <span className={`num text-[28px] font-semibold leading-none tracking-tight ${live ? 'text-fg' : 'text-fg-faint'}`}>{fmtDur((call.endedAt ?? now) - call.startedAt)}</span>
          {(call.status === 'ringing' || call.status === 'ai') && <Button tone="primary" onClick={() => send({ type: 'call.answer', id: call.id })}><Headset size={15} />{call.status === 'ai' ? tr('Перехватить у ИИ') : tr('Принять')}</Button>}
          {call.status === 'active' && <Button onClick={() => send({ type: 'call.end.operator', id: call.id })}><PhoneOff size={15} />{tr('Завершить')}</Button>}
        </div>
      </header>

      {/* Что сделал ИИ: одна строка вместо отдельной колонки */}
      {steps.length > 0 && (
        <div className="mx-6 flex flex-wrap items-center gap-1.5 border-y border-line py-2.5">
          <Sparkles size={14} className="mr-0.5 text-ai" />
          {steps.map((s, i) => (
            <span key={i} className={`rounded-full px-2 py-0.5 text-xs ${s.warn ? 'bg-p2/12 text-p2' : 'bg-raised text-fg-muted'}`}>{s.t}</span>
          ))}
        </div>
      )}

      <div ref={box} className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
        {lines.length === 0 && !call.partial && <p className="py-8 text-center text-sm text-fg-faint">{tr('Ждём первую фразу звонящего…')}</p>}
        <ol className="space-y-4">
          {lines.map((l, i) => {
            const caller = l.role === 'caller'
            const sound = /^\s*\[.*\]\s*$/.test(l.text)
            return (
              <li key={i} className={`rise flex gap-3 ${caller ? '' : 'flex-row-reverse'}`}>
                <span className={`mt-5 grid size-8 shrink-0 place-items-center rounded-full text-[11px] font-semibold ${caller ? 'bg-nav text-nav-fg' : l.role === 'ai' ? 'bg-ai/12 text-ai' : 'bg-info/10 text-info'}`}>
                  {caller ? tr('З') : l.role === 'ai' ? <Bot size={15} /> : <Headset size={15} />}
                </span>
                <div className={`flex max-w-[80%] flex-col ${caller ? 'items-start' : 'items-end'}`}>
                  <div className="mb-1 text-xs text-fg-faint">{caller ? tr('Звонящий') : l.role === 'ai' ? tr('ИИ-линия') : tr('Оператор')} · <span className="num">{fmtDur(l.t - call.startedAt)}</span></div>
                  <div className={`rounded-2xl px-4 py-2.5 text-[15px] leading-relaxed ${sound ? 'bg-p2/10 italic text-p2' : caller ? 'rounded-tl-md bg-raised text-fg ring-1 ring-line' : 'rounded-tr-md bg-canvas text-fg-muted'}`}>
                    {caller ? highlight(l.text) : l.text}
                  </div>
                </div>
              </li>
            )
          })}
          {call.partial && live && (
            <li className="flex gap-3">
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-nav text-[11px] font-semibold text-nav-fg">{tr('З')}</span>
              <div className="rounded-2xl rounded-tl-md border border-dashed border-line-strong px-4 py-2.5 text-[15px] text-fg-faint"><span className="eq mr-2 text-fg-faint"><span /><span /><span /></span>{call.partial}</div>
            </li>
          )}
        </ol>
      </div>

      {live && (
        <footer className="shrink-0 space-y-2 border-t border-line px-6 py-4">
          {q && (
            <button onClick={() => say(q)} className="flex w-full items-center gap-3 rounded-xl bg-ai/8 px-4 py-2.5 text-left transition-colors hover:bg-ai/12">
              <Sparkles size={15} className="shrink-0 text-ai" />
              <span className="min-w-0 flex-1 text-sm text-fg"><span className="font-medium text-ai">{tr('Спросить: ')}</span>{q}</span>
            </button>
          )}
          <form onSubmit={(e) => { e.preventDefault(); say(text) }} className="flex gap-2">
            <input value={text} onChange={(e) => setText(e.target.value)} aria-label={tr('Реплика оператора')} placeholder={tr('Ответ звонящему — будет озвучен')}
              className="h-10 flex-1 rounded-xl bg-raised px-4 text-sm outline-none ring-1 ring-line placeholder:text-fg-faint focus:ring-info/50" />
            <Button tone="primary" className="!h-10 !w-10 !rounded-xl !px-0" aria-label={tr('Отправить')}><ArrowUp size={16} /></Button>
          </form>
        </footer>
      )}
    </div>
  )
}
