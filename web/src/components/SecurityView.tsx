import { useState } from 'react'
import { ShieldCheck, ShieldAlert, Zap, Check, X } from 'lucide-react'
import type { Snapshot } from '../lib/types'
import { api, fmtClock } from '../lib/live'
import { Button, Empty, Panel } from './ui/kit'
import { pick, tr } from '../lib/i18n'

const LEVEL: Record<string, { label: string; cls: string }> = {
  critical: { label: 'критично', cls: 'text-p1' },
  high: { label: 'высокий', cls: 'text-p2' },
  medium: { label: 'средний', cls: 'text-info' },
}

const CONTROLS = [
  ['TDoS-фильтр', 'не больше 10 звонков в минуту с одного адреса, 25 одновременно'],
  ['Защита ИИ от команд', 'речь звонящего — только данные, не инструкции'],
  ['Вход оператора', 'пароль, токен сессии на 12 часов, блокировка подбора'],
  ['Журнал действий', 'цепочка SHA-256: подделку любой записи видно сразу'],
  ['Персональные данные', 'номера телефонов маскируются в журнале, ключи только на сервере'],
]

export default function SecurityView({ snap, send }: { snap: Snapshot; send: (m: Record<string, unknown>) => void }) {
  const [verify, setVerify] = useState<{ ok: boolean; length?: number; brokenAt?: number } | null>(null)
  const check = async () => setVerify(await api<{ ok: boolean; length?: number; brokenAt?: number }>('/api/audit/verify').catch(() => ({ ok: false })))
  const crit = snap.security.filter((s) => s.level === 'critical').length

  return (
    <div className="grid h-full grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="flex min-h-0 flex-col border-r border-line">
        <Panel title={tr('Защита линии')} className="shrink-0 border-b">
          <ul className="divide-y divide-line">
            {CONTROLS.map(([k, v]) => (
              <li key={k} className="flex items-start gap-3 px-4 py-2.5">
                <Check size={14} className="mt-0.5 shrink-0 text-ok" />
                <div><div className="text-[13px] font-medium">{tr(k)}</div><div className="text-xs text-fg-faint">{tr(v)}</div></div>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title={<>{tr('События безопасности')} <span className="num ml-1 text-fg-muted">{snap.security.length}</span>{crit > 0 && <span className="num ml-2 text-p1">{crit} {tr('крит.')}</span>}</>}
          right={<Button size="sm" onClick={() => send({ type: 'tdos.simulate' })}><Zap size={13} />{tr('Симулировать TDoS')}</Button>} bodyClass="overflow-y-auto">
          {snap.security.length === 0 && <Empty icon={<ShieldCheck size={18} />} title={tr('Угроз не обнаружено')} hint={tr('Нажмите «Симулировать TDoS», чтобы показать, как фильтр отсекает автодозвон.')} />}
          <ul>
            {[...snap.security].reverse().map((s) => (
              <li key={s.id} className="border-b border-line px-4 py-3">
                <div className="flex items-baseline gap-2">
                  <span className={`text-[11px] font-medium uppercase tracking-wider ${LEVEL[s.level]?.cls}`}>{tr(LEVEL[s.level]?.label ?? '')}</span>
                  <span className="min-w-0 flex-1 truncate text-[13px] font-medium">{pick(s, 'title')}</span>
                  <span className="num text-[11px] text-fg-faint">{fmtClock(s.t)}</span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-fg-muted">{pick(s, 'details')}</p>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <Panel title={<>{tr('Журнал действий')} <span className="num ml-1 text-fg-muted">{snap.audit.length}</span></>}
        right={<Button size="sm" onClick={check}><ShieldCheck size={13} />{tr('Проверить целостность')}</Button>} bodyClass="flex flex-col">
        {verify && (
          <div className={`flex items-center gap-2 border-b border-line px-4 py-2.5 text-[13px] ${verify.ok ? 'text-ok' : 'text-p1'}`}>
            {verify.ok ? <Check size={14} /> : <X size={14} />}
            {verify.ok ? tr('Журнал не изменён: {n} записей, хеши сходятся', { n: verify.length ?? 0 }) : verify.brokenAt ? tr('Цепочка нарушена на записи #{n}', { n: verify.brokenAt }) : tr('Проверка не удалась')}
          </div>
        )}
        <div className="min-h-0 flex-1 overflow-y-auto">
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-panel"><tr className="text-left">{['#', tr('время'), tr('кто'), tr('действие'), tr('хеш')].map((h) => <th key={h} className="label border-b border-line px-4 py-2 !text-[10px]">{h}</th>)}</tr></thead>
            <tbody className="num font-mono">
              {[...snap.audit].reverse().map((a) => (
                <tr key={a.i} className="border-b border-line/60 hover:bg-raised/50">
                  <td className="px-4 py-1.5 text-fg-faint">{a.i}</td>
                  <td className="px-4 py-1.5 text-fg-muted">{fmtClock(a.t)}</td>
                  <td className={`px-4 py-1.5 ${a.actor === 'ai' ? 'text-ai' : a.actor.includes('guard') ? 'text-p1' : 'text-fg'}`}>{a.actor}</td>
                  <td className="px-4 py-1.5 text-fg">{a.action}</td>
                  <td className="px-4 py-1.5 text-fg-faint">{a.hash.slice(0, 10)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="flex items-center gap-1.5 border-t border-line px-4 py-2.5 text-xs text-fg-faint"><ShieldAlert size={12} />{tr('Каждая запись содержит хеш предыдущей. Изменить прошлое незаметно нельзя.')}</p>
      </Panel>
    </div>
  )
}
