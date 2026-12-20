import { Bot, PhoneIncoming, PhoneCall, CheckCircle2, MapPin } from 'lucide-react'
import type { Call } from '../lib/types'
import { CATEGORY, PRIORITY } from '../lib/types'
import { fmtDur, useNow } from '../lib/live'

const GROUPS: { key: string; title: string; match: (c: Call) => boolean }[] = [
  { key: 'in', title: 'Входящие', match: (c) => c.status === 'ringing' },
  { key: 'ai', title: 'Принимает ИИ', match: (c) => c.status === 'ai' },
  { key: 'act', title: 'На линии', match: (c) => c.status === 'active' },
  { key: 'done', title: 'Завершённые', match: (c) => c.status === 'confirmed' || c.status === 'closed' },
]

export default function CallList({ calls, selected, onSelect }: { calls: Call[]; selected: string | null; onSelect: (id: string) => void }) {
  const now = useNow()
  const sorted = [...calls].reverse()
  return (
    <div className="flex h-full flex-col gap-4 overflow-y-auto p-3">
      {GROUPS.map((g) => {
        const items = sorted.filter(g.match).slice(0, g.key === 'done' ? 12 : 30)
        return (
          <section key={g.key}>
            <h3 className="mb-2 flex items-center justify-between px-1 text-xs font-medium uppercase tracking-wider text-slate-400">
              {g.title}<span className="rounded-full bg-white/5 px-2 py-0.5 text-[11px] text-slate-300">{items.length}</span>
            </h3>
            <div className="flex flex-col gap-1.5">
              {items.length === 0 && <p className="px-1 text-xs text-slate-500">Пусто</p>}
              {items.map((c) => {
                const cat = c.card ? CATEGORY[c.card.category] : null
                const Icon = c.status === 'ringing' ? PhoneIncoming : c.status === 'ai' ? Bot : c.status === 'active' ? PhoneCall : CheckCircle2
                return (
                  <button key={c.id} onClick={() => onSelect(c.id)}
                    className={`group flex w-full items-start gap-2.5 rounded-lg p-2.5 text-left ring-1 transition ${selected === c.id ? 'bg-ink-700 ring-cyan-400/50' : 'bg-ink-850 ring-white/5 hover:bg-ink-800'}`}>
                    <span className={`relative mt-0.5 grid size-7 shrink-0 place-items-center rounded-full ${c.status === 'ringing' ? 'ring-pulse bg-rose-500/20 text-rose-300' : c.status === 'ai' ? 'bg-violet-500/20 text-violet-300' : c.status === 'active' ? 'bg-cyan-500/20 text-cyan-300' : 'bg-white/5 text-slate-400'}`}>
                      <Icon size={15} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-medium">№{c.id} · {cat ? cat.ru : 'Анализ…'}</span>
                        <span className="font-mono text-[11px] text-slate-400">{fmtDur((c.endedAt ?? now) - c.startedAt)}</span>
                      </span>
                      <span className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-400">
                        {c.card && <span className={`rounded px-1.5 py-px text-[10px] font-medium ${PRIORITY[c.card.priority].cls}`}>P{c.card.priority}</span>}
                        {c.speechLoc && <><MapPin size={11} /><span className="truncate">{c.speechLoc.name}</span></>}
                        {!c.speechLoc && <span className="truncate">{c.phone}</span>}
                      </span>
                    </span>
                  </button>
                )
              })}
            </div>
          </section>
        )
      })}
    </div>
  )
}
