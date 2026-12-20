import { useState } from 'react'
import { Radar, X } from 'lucide-react'
import MapView from './MapView'
import type { Snapshot, Point } from '../lib/types'
import { CATEGORY, SERVICE } from '../lib/types'
import { fmtTime } from '../lib/live'
import { Button, Dot, Empty, Panel, PriorityTag } from './ui/kit'

export default function ShiftView({ snap, send }: { snap: Snapshot; send: (m: Record<string, unknown>) => void }) {
  const [focus, setFocus] = useState<Point | null>(null)
  const open = [...snap.incidents].reverse().filter((i) => i.status !== 'closed')
  const zones = snap.zones.filter((z) => z.active)
  const byCat = Object.entries(open.reduce<Record<string, number>>((a, i) => ({ ...a, [i.category]: (a[i.category] || 0) + 1 }), {})).sort((a, b) => b[1] - a[1])

  return (
    <div className="grid h-full grid-cols-[minmax(0,1fr)_400px]">
      <div className="relative min-h-0">
        <MapView incidents={snap.incidents} zones={snap.zones} focus={focus} zoom={12} />
        {/* Легенда поверх карты */}
        <div className="pointer-events-none absolute bottom-6 left-4 z-[500] rounded-md border border-line bg-canvas/85 px-3 py-2.5 backdrop-blur">
          <div className="label mb-1.5">На карте</div>
          <ul className="space-y-1 text-xs text-fg-muted">
            {byCat.length === 0 && <li>Нет открытых происшествий</li>}
            {byCat.map(([k, n]) => <li key={k} className="flex items-center gap-2"><Dot color={CATEGORY[k]?.color ?? '#8c95a1'} />{CATEGORY[k]?.ru ?? k}<span className="num ml-auto pl-4 text-fg-faint">{n}</span></li>)}
            {zones.length > 0 && <li className="flex items-center gap-2"><span className="size-2 rounded-full border border-dashed border-p1" />Зона ИИ-линии<span className="num ml-auto pl-4 text-fg-faint">{zones.length}</span></li>}
          </ul>
        </div>
      </div>

      <div className="flex min-h-0 flex-col border-l border-line bg-panel">
        {zones.length > 0 && (
          <Panel title="Зоны ИИ-линии" className="shrink-0 border-b">
            <ul className="px-4 py-2">
              {zones.map((z) => (
                <li key={z.id} className="flex items-center gap-2 py-1.5 text-[13px]">
                  <Radar size={14} className="text-p1" />
                  <span className="min-w-0 flex-1 truncate">{z.title}</span>
                  <span className="num text-xs text-fg-faint">{z.radius} м</span>
                  <Button size="sm" tone="ghost" onClick={() => send({ type: 'zone.close', id: z.id })} aria-label={`Снять зону ${z.title}`}><X size={13} />Снять</Button>
                </li>
              ))}
            </ul>
            <p className="px-4 pb-3 text-xs leading-relaxed text-fg-faint">Новые звонки из зоны сначала принимает ИИ: говорит, что службы уже едут, и записывает новые подробности.</p>
          </Panel>
        )}
        <Panel title={<>Происшествия смены <span className="num ml-1 text-fg-muted">{open.length}</span></>} bodyClass="overflow-y-auto">
          {open.length === 0 && <Empty title="Открытых происшествий нет" hint="Они появятся здесь, когда оператор передаст карточку службам." />}
          <ul>
            {open.map((i) => {
              const hasZone = snap.zones.some((z) => z.incidentId === i.id && z.active)
              return (
                <li key={i.id} className="border-b border-line">
                  <button onClick={() => i.location && setFocus(i.location)} className="w-full px-4 pt-3 text-left hover:bg-raised/50">
                    <div className="flex items-center gap-2">
                      <Dot color={CATEGORY[i.category]?.color ?? '#8c95a1'} />
                      <span className="min-w-0 flex-1 truncate text-[13px] font-medium">{i.title}</span>
                      <PriorityTag p={i.priority} compact />
                    </div>
                    <div className="mt-1 truncate pl-4 text-xs text-fg-faint"><span className="num">{i.id}</span> · {i.address} · <span className="num">{fmtTime(i.createdAt)}</span></div>
                  </button>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 pb-3 pl-8 pt-2 text-xs text-fg-muted">
                    {i.services.map((s) => <span key={s}><span className="num font-medium text-fg">{SERVICE[s]?.short}</span> {SERVICE[s]?.ru}</span>)}
                    <span className="text-fg-faint">звонков: <span className="num">{Math.max(1, i.callIds.length)}</span></span>
                    {!hasZone && i.location && i.priority <= 2 && (
                      <Button size="sm" tone="ghost" className="ml-auto" onClick={() => send({ type: 'zone.create', incidentId: i.id, radius: 1000 })}><Radar size={13} />Зона 1 км</Button>
                    )}
                  </div>
                  {i.updates.length > 0 && (
                    <ul className="mx-4 mb-3 ml-8 space-y-1 border-l border-line pl-3 text-xs text-fg-muted">
                      {i.updates.slice(-3).map((u, k) => <li key={k}><span className="num text-fg-faint">{fmtTime(u.t)}</span> {u.text}</li>)}
                    </ul>
                  )}
                </li>
              )
            })}
          </ul>
        </Panel>
      </div>
    </div>
  )
}
