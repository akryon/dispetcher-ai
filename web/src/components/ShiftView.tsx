import { useState } from 'react'
import { Radar, XCircle } from 'lucide-react'
import MapView from './MapView'
import type { Snapshot, Point } from '../lib/types'
import { CATEGORY, PRIORITY, SERVICE } from '../lib/types'
import { fmtTime } from '../lib/live'

export default function ShiftView({ snap, send }: { snap: Snapshot; send: (m: Record<string, unknown>) => void }) {
  const [focus, setFocus] = useState<Point | null>(null)
  const open = [...snap.incidents].reverse().filter((i) => i.status !== 'closed')
  return (
    <div className="grid h-full grid-cols-[minmax(0,1fr)_420px] gap-3 p-3">
      <MapView incidents={snap.incidents} zones={snap.zones} focus={focus} zoom={12} />
      <div className="flex min-h-0 flex-col gap-3">
        {snap.zones.some((z) => z.active) && (
          <div className="rounded-xl bg-rose-500/10 p-3 ring-1 ring-rose-400/40">
            <h3 className="mb-2 flex items-center gap-2 text-sm font-medium text-rose-200"><Radar size={16} />Активные зоны происшествий</h3>
            {snap.zones.filter((z) => z.active).map((z) => (
              <div key={z.id} className="flex items-center justify-between gap-2 text-sm">
                <span>{z.title} · {z.radius} м</span>
                <button onClick={() => send({ type: 'zone.close', id: z.id })} className="flex items-center gap-1 text-xs text-rose-200 hover:text-white"><XCircle size={14} />Снять</button>
              </div>
            ))}
            <p className="mt-2 text-xs text-rose-100/70">Звонки из зоны сначала принимает ИИ: сообщает, что службы едут, и собирает новые данные</p>
          </div>
        )}
        <div className="min-h-0 flex-1 overflow-y-auto rounded-xl bg-ink-850 p-3 ring-1 ring-white/5">
          <h3 className="mb-2 text-xs font-medium uppercase tracking-wider text-slate-400">Происшествия смены · {open.length}</h3>
          <div className="space-y-2">
            {open.map((i) => (
              <div key={i.id} className="rounded-lg bg-ink-800 p-3 ring-1 ring-white/5">
                <button onClick={() => i.location && setFocus(i.location)} className="w-full text-left">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 font-medium"><span className="size-2.5 rounded-full" style={{ background: CATEGORY[i.category]?.color }} />{i.title}</span>
                    <span className={`rounded px-1.5 py-px text-[10px] font-medium ${PRIORITY[i.priority]?.cls}`}>P{i.priority}</span>
                  </div>
                  <div className="mt-1 text-xs text-slate-400">{i.id} · {i.address} · {fmtTime(i.createdAt)} · звонков: {Math.max(1, i.callIds.length)}</div>
                </button>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  {i.services.map((s) => <span key={s} className={`rounded px-1.5 py-px text-[11px] ring-1 ${SERVICE[s]?.cls}`}>{SERVICE[s]?.ru}</span>)}
                  {!snap.zones.some((z) => z.incidentId === i.id && z.active) && i.location && (
                    <button onClick={() => send({ type: 'zone.create', incidentId: i.id, radius: 1000 })}
                      className="ml-auto flex items-center gap-1 rounded-md bg-rose-500/15 px-2 py-0.5 text-[11px] text-rose-200 ring-1 ring-rose-400/30 hover:bg-rose-500/25">
                      <Radar size={12} />Создать зону 1 км
                    </button>
                  )}
                </div>
                {i.updates.length > 0 && (
                  <ul className="mt-2 space-y-1 border-t border-white/5 pt-2 text-xs text-slate-300">
                    {i.updates.slice(-4).map((u, k) => <li key={k}>· {fmtTime(u.t)} {u.text}</li>)}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
