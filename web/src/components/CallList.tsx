import { Bot, Headset, PhoneIncoming, Check } from 'lucide-react'
import type { Call } from '../lib/types'
import { CATEGORY } from '../lib/types'
import { fmtDur, fmtTime, useNow } from '../lib/live'

const GROUPS: { key: string; title: string; match: (c: Call) => boolean }[] = [
  { key: 'in', title: 'Ждут оператора', match: (c) => c.status === 'ringing' },
  { key: 'ai', title: 'Говорит ИИ-линия', match: (c) => c.status === 'ai' },
  { key: 'act', title: 'На линии', match: (c) => c.status === 'active' },
  { key: 'done', title: 'Завершены', match: (c) => c.status === 'confirmed' || c.status === 'closed' },
]
const pColor = (p?: number) => (p === 1 ? 'var(--color-p1)' : p === 2 ? 'var(--color-p2)' : p === 3 ? 'var(--color-p3)' : 'transparent')

export default function CallList({ calls, selected, onSelect }: { calls: Call[]; selected: string | null; onSelect: (id: string) => void }) {
  const now = useNow()
  const sorted = [...calls].reverse()
  return (
    <div className="h-full overflow-y-auto pb-4">
      {GROUPS.map((g) => {
        const items = sorted.filter(g.match).slice(0, g.key === 'done' ? 15 : 40)
        if (g.key !== 'in' && items.length === 0) return null
        return (
          <section key={g.key}>
            <h3 className="sticky top-0 z-10 flex h-8 items-center justify-between bg-panel/95 px-4 backdrop-blur">
              <span className="label">{g.title}</span>
              <span className="num text-[11px] text-fg-faint">{items.length}</span>
            </h3>
            {items.length === 0 && <p className="px-4 pb-3 text-[13px] text-fg-faint">Очередь пуста</p>}
            <ul>
              {items.map((c) => {
                const cat = c.card ? CATEGORY[c.card.category] : null
                const live = c.status !== 'confirmed' && c.status !== 'closed'
                const sel = selected === c.id
                return (
                  <li key={c.id}>
                    <button onClick={() => onSelect(c.id)} aria-current={sel}
                      className={`relative flex w-full items-start gap-3 px-4 py-2.5 text-left transition-colors ${sel ? 'bg-hover' : 'hover:bg-raised'}`}>
                      {/* полоса приоритета слева: видно издалека */}
                      <span className="absolute inset-y-1.5 left-0 w-[3px] rounded-r" style={{ background: pColor(c.card?.priority) }} />
                      <span className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-full ${c.status === 'ringing' ? 'ringing bg-p1/15 text-p1' : c.status === 'ai' ? 'bg-ai/12 text-ai' : c.status === 'active' ? 'bg-info/12 text-info' : 'text-fg-faint'}`}>
                        {c.status === 'ringing' ? <PhoneIncoming size={13} /> : c.status === 'ai' ? <Bot size={13} /> : c.status === 'active' ? <Headset size={13} /> : <Check size={13} />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline justify-between gap-2">
                          <span className={`truncate text-[13px] font-medium ${live ? 'text-fg' : 'text-fg-muted'}`}>{c.card?.title || (cat ? cat.ru : 'Идёт анализ…')}</span>
                          <span className={`num shrink-0 text-[11px] ${live ? 'text-fg-muted' : 'text-fg-faint'}`}>{live ? fmtDur(now - c.startedAt) : fmtTime(c.startedAt)}</span>
                        </span>
                        <span className="mt-0.5 flex items-center gap-1.5 text-xs text-fg-faint">
                          <span className="num">№{c.id}</span>
                          <span>·</span>
                          <span className="truncate">{c.speechLoc?.name || c.card?.address_text || (c.lang === 'ru' ? 'рус' : 'oʻzb')}</span>
                        </span>
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        )
      })}
    </div>
  )
}
