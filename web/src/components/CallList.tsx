import { Bot, Headset, PhoneIncoming } from 'lucide-react'
import type { Call } from '../lib/types'
import { CATEGORY, catName } from '../lib/types'
import { fmtDur, fmtTime, useNow } from '../lib/live'
import { pick, tr } from '../lib/i18n'

// Очередь живёт в «рамке» интерфейса (30%): тёмно-синий фон, светлый текст
const GROUPS: { key: string; title: string; match: (c: Call) => boolean }[] = [
  { key: 'in', title: 'Ждут оператора', match: (c) => c.status === 'ringing' },
  { key: 'ai', title: 'Говорит ИИ', match: (c) => c.status === 'ai' },
  { key: 'act', title: 'На линии', match: (c) => c.status === 'active' },
  { key: 'done', title: 'Обработаны', match: (c) => c.status === 'confirmed' || c.status === 'closed' },
]
const pColor = (p?: number) => (p === 1 ? 'var(--c-p1)' : p === 2 ? 'var(--c-p2)' : 'var(--c-nav-muted)')

export default function CallList({ calls, selected, onSelect }: { calls: Call[]; selected: string | null; onSelect: (id: string) => void }) {
  const now = useNow()
  const sorted = [...calls].reverse()
  const live = sorted.filter((c) => c.status !== 'confirmed' && c.status !== 'closed')
  return (
    <div className="h-full overflow-y-auto px-3 pb-3">
      {live.length === 0 && (
        <div className="mt-3 rounded-lg border border-dashed border-nav-line px-3 py-4 text-center">
          <div className="text-[13px] text-nav-fg">{tr('Новых вызовов нет')}</div>
          <div className="mt-0.5 text-xs text-nav-muted">{tr('Новый звонок появится здесь')}</div>
        </div>
      )}
      {GROUPS.map((g) => {
        const items = sorted.filter(g.match).slice(0, g.key === 'done' ? 12 : 40)
        if (!items.length) return null
        const isLive = g.key !== 'done'
        return (
          <section key={g.key} className="mt-4">
            <h3 className="mb-1.5 flex items-center justify-between px-2 text-xs text-nav-muted">
              <span>{tr(g.title)}</span><span className="num">{items.length}</span>
            </h3>
            <ul className="space-y-0.5">
              {items.map((c) => {
                const cat = c.card ? CATEGORY[c.card.category] : null
                const sel = selected === c.id
                return (
                  <li key={c.id}>
                    <button onClick={() => onSelect(c.id)} aria-current={sel}
                      className={`flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left transition-colors ${sel ? 'bg-nav-2' : 'hover:bg-nav-2/60'}`}>
                      {isLive ? (
                        <span className={`grid size-7 shrink-0 place-items-center rounded-full ${c.status === 'ringing' ? 'ringing bg-accent text-white' : c.status === 'ai' ? 'bg-ai/25 text-nav-fg' : 'bg-white/10 text-nav-fg'}`}>
                          {c.status === 'ringing' ? <PhoneIncoming size={13} /> : c.status === 'ai' ? <Bot size={13} /> : <Headset size={13} />}
                        </span>
                      ) : <span className="mx-[11px] size-1.5 shrink-0 rounded-full" style={{ background: pColor(c.card?.priority) }} />}
                      <span className="min-w-0 flex-1">
                        <span className={`block truncate text-[13px] ${sel || isLive ? 'font-medium text-nav-fg' : 'text-nav-fg/85'}`}>{pick(c.card, 'title') || (cat ? catName(c.card!.category) : tr('Идёт анализ…'))}</span>
                        <span className="block truncate text-xs text-nav-muted">{c.speechLoc?.district || c.card?.district || c.speechLoc?.name || (c.lang === 'ru' ? tr('русский') : 'oʻzbekcha')}</span>
                      </span>
                      <span className="num shrink-0 self-start pt-0.5 text-[11px] text-nav-muted">{isLive ? fmtDur(now - c.startedAt) : fmtTime(c.startedAt)}</span>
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
