import { useEffect, useRef, useState } from 'react'
import { Bot, Headset, Lightbulb, Phone, PhoneOff, Send, User, Globe2 } from 'lucide-react'
import type { Call } from '../lib/types'
import { fmtDur, useNow } from '../lib/live'

const SOURCE: Record<string, string> = { demo: 'Демо-звонок', 'web-phone': 'Телефон (веб)', sip: 'Телефонная линия' }

export default function CallPanel({ call, send }: { call: Call; send: (m: Record<string, unknown>) => void }) {
  const now = useNow()
  const [text, setText] = useState('')
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => { box.current?.scrollTo({ top: box.current.scrollHeight, behavior: 'smooth' }) }, [call.transcript.length, call.partial])

  const say = (t: string) => { if (t.trim()) { send({ type: 'operator.say', id: call.id, text: t }); setText('') } }
  const q = call.card ? (call.lang === 'ru' ? call.card.next_question_ru : call.card.next_question_caller_lang || call.card.next_question_ru) : null
  const live = call.status === 'active' || call.status === 'ai' || call.status === 'ringing'

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center justify-between gap-3 border-b border-white/10 px-5 py-3">
        <div className="flex items-center gap-3">
          <span className={`grid size-9 place-items-center rounded-full ${live ? 'bg-rose-500/20 text-rose-300' : 'bg-white/5 text-slate-400'}`}><Phone size={18} /></span>
          <div>
            <div className="flex items-center gap-2 text-base font-medium">Вызов №{call.id}
              <span className="rounded-md bg-white/5 px-2 py-0.5 text-xs font-normal text-slate-300">{SOURCE[call.source] ?? call.source}</span>
              <span className="flex items-center gap-1 rounded-md bg-white/5 px-2 py-0.5 text-xs font-normal text-slate-300"><Globe2 size={12} />{call.lang === 'ru' ? 'Русский' : 'Oʻzbekcha'}</span>
            </div>
            <div className="text-xs text-slate-400">{call.phone}{call.flags.filter((f) => f !== 'manip').map((f) => <span key={f} className="ml-2 text-amber-300">· {f}</span>)}</div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="font-mono text-lg tabular-nums text-slate-200">{fmtDur((call.endedAt ?? now) - call.startedAt)}</span>
          {(call.status === 'ringing' || call.status === 'ai') && (
            <button onClick={() => send({ type: 'call.answer', id: call.id })} className="flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-2 text-sm font-medium text-emerald-950 hover:bg-emerald-400">
              <Headset size={16} />{call.status === 'ai' ? 'Перехватить у ИИ' : 'Принять'}
            </button>
          )}
          {call.status === 'active' && (
            <button onClick={() => send({ type: 'call.end.operator', id: call.id })} className="flex items-center gap-1.5 rounded-lg bg-white/5 px-3 py-2 text-sm text-slate-300 ring-1 ring-white/10 hover:bg-white/10">
              <PhoneOff size={16} />Завершить
            </button>
          )}
        </div>
      </header>

      <div ref={box} className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
        {call.transcript.length === 0 && <p className="text-sm text-slate-500">Ожидание речи звонящего…</p>}
        {call.transcript.map((l, i) => {
          const sound = /^\s*\[.*\]\s*$/.test(l.text)
          return (
            <div key={i} className={`flex gap-2.5 ${l.role === 'caller' ? '' : 'flex-row-reverse'}`}>
              <span className={`grid size-7 shrink-0 place-items-center rounded-full ${l.role === 'caller' ? 'bg-rose-500/15 text-rose-300' : l.role === 'ai' ? 'bg-violet-500/20 text-violet-300' : 'bg-cyan-500/15 text-cyan-300'}`}>
                {l.role === 'caller' ? <User size={14} /> : l.role === 'ai' ? <Bot size={14} /> : <Headset size={14} />}
              </span>
              <div className={`max-w-[78%] rounded-2xl px-3.5 py-2 text-[15px] leading-relaxed ${sound ? 'bg-amber-500/10 italic text-amber-200 ring-1 ring-amber-400/30' : l.role === 'caller' ? 'bg-ink-800' : l.role === 'ai' ? 'bg-violet-500/15 text-violet-100' : 'bg-cyan-500/10 text-cyan-50'}`}>
                <div className="mb-0.5 text-[11px] text-slate-400">{l.role === 'caller' ? 'Звонящий' : l.role === 'ai' ? 'ИИ-помощник 112' : 'Оператор'}</div>
                {l.text}
              </div>
            </div>
          )
        })}
        {call.partial && live && (
          <div className="flex gap-2.5">
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-rose-500/15 text-rose-300"><User size={14} /></span>
            <div className="max-w-[78%] rounded-2xl bg-ink-800/60 px-3.5 py-2 text-[15px] italic text-slate-300 ring-1 ring-dashed ring-white/10">
              <div className="mb-0.5 text-[11px] not-italic text-slate-500">Говорит…</div>{call.partial}
            </div>
          </div>
        )}
      </div>

      {live && (
        <footer className="space-y-2 border-t border-white/10 px-5 py-3">
          {q && (
            <button onClick={() => say(q)} className="flex w-full items-center gap-2 rounded-lg bg-amber-400/10 px-3 py-2 text-left text-sm text-amber-100 ring-1 ring-amber-400/30 hover:bg-amber-400/15">
              <Lightbulb size={16} className="shrink-0 text-amber-300" />
              <span className="flex-1"><span className="text-amber-300">Подсказка ИИ:</span> {q}</span>
              <span className="text-xs text-amber-300/80">нажмите, чтобы задать</span>
            </button>
          )}
          <form onSubmit={(e) => { e.preventDefault(); say(text) }} className="flex gap-2">
            <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Реплика оператора (в демо вместо голоса)…"
              className="flex-1 rounded-lg bg-ink-800 px-3 py-2 text-sm outline-none ring-1 ring-white/10 placeholder:text-slate-500 focus:ring-cyan-400/50" />
            <button className="grid size-9 place-items-center rounded-lg bg-cyan-500 text-cyan-950 hover:bg-cyan-400" aria-label="Отправить"><Send size={16} /></button>
          </form>
        </footer>
      )}
    </div>
  )
}
