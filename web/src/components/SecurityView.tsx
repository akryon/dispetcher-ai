import { useState } from 'react'
import { ShieldAlert, ShieldCheck, Link as LinkIcon, Zap } from 'lucide-react'
import type { Snapshot } from '../lib/types'
import { fmtTime } from '../lib/live'

const LEVEL: Record<string, string> = {
  critical: 'bg-rose-500/15 ring-rose-400/40 text-rose-100',
  high: 'bg-orange-500/10 ring-orange-400/40 text-orange-100',
  medium: 'bg-cyan-500/10 ring-cyan-400/30 text-cyan-100',
}

export default function SecurityView({ snap, send }: { snap: Snapshot; send: (m: Record<string, unknown>) => void }) {
  const [verify, setVerify] = useState<{ ok: boolean; length?: number; brokenAt?: number } | null>(null)
  const check = async () => setVerify(await fetch('/api/audit/verify').then((r) => r.json()))

  return (
    <div className="grid h-full grid-cols-2 gap-3 p-3">
      <div className="flex min-h-0 flex-col rounded-xl bg-ink-850 p-4 ring-1 ring-white/5">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="flex items-center gap-2 font-medium"><ShieldAlert size={18} className="text-rose-300" />События кибербезопасности</h3>
          <button onClick={() => send({ type: 'tdos.simulate' })} className="flex items-center gap-1.5 rounded-lg bg-rose-500/15 px-3 py-1.5 text-xs text-rose-200 ring-1 ring-rose-400/30 hover:bg-rose-500/25">
            <Zap size={14} />Симулировать TDoS-атаку
          </button>
        </div>
        <div className="mb-3 grid grid-cols-3 gap-2 text-center text-xs">
          {[['TDoS-фильтр', 'активен'], ['Защита ИИ', 'активна'], ['Шифрование', 'AES-256 / TLS']].map(([a, b]) => (
            <div key={a} className="rounded-lg bg-emerald-500/10 p-2 text-emerald-200 ring-1 ring-emerald-400/20"><div className="text-slate-300">{a}</div><div className="font-medium">{b}</div></div>
          ))}
        </div>
        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto">
          {snap.security.length === 0 && <p className="text-sm text-slate-500">Угроз не обнаружено</p>}
          {[...snap.security].reverse().map((s) => (
            <div key={s.id} className={`rounded-lg p-3 text-sm ring-1 ${LEVEL[s.level]}`}>
              <div className="flex items-center justify-between font-medium"><span>{s.title}</span><span className="font-mono text-xs opacity-70">{fmtTime(s.t)}</span></div>
              <p className="mt-1 text-xs opacity-90">{s.details}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="flex min-h-0 flex-col rounded-xl bg-ink-850 p-4 ring-1 ring-white/5">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="flex items-center gap-2 font-medium"><LinkIcon size={18} className="text-cyan-300" />Журнал действий (хеш-цепочка)</h3>
          <button onClick={check} className="flex items-center gap-1.5 rounded-lg bg-cyan-500/15 px-3 py-1.5 text-xs text-cyan-200 ring-1 ring-cyan-400/30 hover:bg-cyan-500/25">
            <ShieldCheck size={14} />Проверить целостность
          </button>
        </div>
        {verify && (
          <div className={`mb-3 rounded-lg p-2.5 text-sm ring-1 ${verify.ok ? 'bg-emerald-500/10 text-emerald-200 ring-emerald-400/30' : 'bg-rose-500/10 text-rose-200 ring-rose-400/30'}`}>
            {verify.ok ? `Журнал не изменён: ${verify.length} записей, цепочка хешей сходится` : `Нарушение целостности на записи #${verify.brokenAt}`}
          </div>
        )}
        <div className="min-h-0 flex-1 overflow-y-auto font-mono text-xs">
          {[...snap.audit].reverse().map((a) => (
            <div key={a.i} className="grid grid-cols-[48px_70px_1fr] gap-2 border-b border-white/5 py-1.5">
              <span className="text-slate-500">#{a.i}</span>
              <span className="text-slate-400">{fmtTime(a.t)}</span>
              <span><span className="text-cyan-300">{a.actor}</span> {a.action} <span className="text-slate-500">{a.hash.slice(0, 12)}…</span></span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
