import { useEffect, useState } from 'react'
import type { Snapshot } from '../lib/types'
import { api } from '../lib/live'
import { tr } from '../lib/i18n'

type Hour = { h: number; calls: number }

// Итоги смены внизу очереди (на тёмно-синей «рамке»)
export default function ShiftSummary({ snap }: { snap: Snapshot }) {
  const [hours, setHours] = useState<Hour[] | null>(null)
  useEffect(() => { api<{ hours: Hour[] }>('/api/forecast').then((f) => setHours(f.hours)).catch(() => {}) }, [])
  const calls = snap.calls
  const byAI = calls.filter((c) => c.closedBy === 'ai').length
  const now = new Date().getHours()
  const max = hours ? Math.max(...hours.map((h) => h.calls)) : 1

  return (
    <div className="m-3 rounded-xl bg-nav-2 px-4 py-3.5">
      <div className="flex items-baseline justify-between">
        <span className="text-xs text-nav-muted">{tr('Смена сегодня')}</span>
        <span className="text-xs text-nav-muted">{tr('ИИ закрыл')} <span className="num font-medium text-nav-fg">{calls.length ? Math.round((100 * byAI) / calls.length) : 0}%</span></span>
      </div>
      <div className="mt-2 grid grid-cols-3 gap-2">
        {[[tr('звонков'), calls.length], [tr('передано'), snap.incidents.length], [tr('сам ИИ'), byAI]].map(([k, v]) => (
          <div key={k as string}><div className="num text-xl font-semibold leading-none text-nav-fg">{v}</div><div className="mt-1 text-[11px] text-nav-muted">{k}</div></div>
        ))}
      </div>
      {hours && (
        <div className="mt-3 flex h-8 items-end gap-[2px]" aria-label={tr('Ожидаемая нагрузка по часам')} title={tr('Ожидаемая нагрузка по часам')}>
          {hours.map((h) => (
            <span key={h.h} className={`flex-1 rounded-[1px] ${h.h === now ? 'bg-accent' : 'bg-white/15'}`} style={{ height: `${Math.max(10, (h.calls / max) * 100)}%` }} />
          ))}
        </div>
      )}
    </div>
  )
}
