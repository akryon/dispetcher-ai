import { useEffect, useState } from 'react'
import type { Snapshot } from '../lib/types'
import { api } from '../lib/live'

type Hour = { h: number; calls: number }

// Сводка смены внизу очереди: итоги и ожидаемая нагрузка по часам
export default function ShiftSummary({ snap }: { snap: Snapshot }) {
  const [hours, setHours] = useState<Hour[] | null>(null)
  useEffect(() => { api<{ hours: Hour[] }>('/api/forecast').then((f) => setHours(f.hours)).catch(() => {}) }, [])
  const calls = snap.calls
  const byAI = calls.filter((c) => c.closedBy === 'ai').length
  const sent = snap.incidents.length
  const merged = snap.incidents.reduce((s, i) => s + Math.max(0, i.callIds.length - 1), 0)
  const now = new Date().getHours()
  const max = hours ? Math.max(...hours.map((h) => h.calls)) : 1
  const cur = hours?.find((h) => h.h === now)

  return (
    <div className="border-t border-line px-4 pb-4 pt-3">
      <div className="label mb-2.5">Смена</div>
      <dl className="grid grid-cols-2 gap-x-3 gap-y-2.5">
        {[['Звонков', calls.length], ['Закрыл ИИ', byAI], ['Передано', sent], ['Склеено дублей', merged]].map(([k, v]) => (
          <div key={k as string}><dd className="num text-lg font-medium leading-none">{v}</dd><dt className="mt-1 text-[11px] text-fg-faint">{k}</dt></div>
        ))}
      </dl>
      {hours && (
        <div className="mt-4">
          <div className="flex items-baseline justify-between text-[11px] text-fg-faint">
            <span>Ожидаемая нагрузка</span>
            {cur && <span className="num text-fg-muted">сейчас ~{cur.calls}/ч</span>}
          </div>
          <div className="mt-1.5 flex h-10 items-end gap-[2px]" aria-label="Прогноз звонков по часам">
            {hours.map((h) => (
              <span key={h.h} title={`${h.h}:00 — ${h.calls} звонков`} className={`flex-1 rounded-[1px] ${h.h === now ? 'bg-ai' : h.h < now ? 'bg-fg-faint/50' : 'bg-bar'}`} style={{ height: `${Math.max(8, (h.calls / max) * 100)}%` }} />
            ))}
          </div>
          <div className="num mt-1 flex justify-between text-[10px] text-fg-faint"><span>00</span><span>06</span><span>12</span><span>18</span><span>23</span></div>
        </div>
      )}
    </div>
  )
}
