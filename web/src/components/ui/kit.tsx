import type { ReactNode, ButtonHTMLAttributes } from 'react'

// Небольшой набор общих элементов, чтобы все экраны выглядели одной системой

export function Panel({ title, right, children, className = '', bodyClass = '' }: { title?: ReactNode; right?: ReactNode; children: ReactNode; className?: string; bodyClass?: string }) {
  return (
    <section className={`flex min-h-0 flex-col border-line bg-panel ${className}`}>
      {title !== undefined && (
        <header className="flex h-10 shrink-0 items-center justify-between gap-2 border-b border-line px-4">
          <h2 className="label">{title}</h2>
          {right}
        </header>
      )}
      <div className={`min-h-0 flex-1 ${bodyClass}`}>{children}</div>
    </section>
  )
}

type Tone = 'default' | 'primary' | 'danger' | 'ghost' | 'ai'
const TONE: Record<Tone, string> = {
  default: 'bg-panel text-fg ring-1 ring-line-strong hover:bg-hover',
  primary: 'bg-nav text-nav-fg hover:bg-nav-2',
  danger: 'bg-accent text-white hover:brightness-105 shadow-[0_6px_16px_-6px_var(--c-accent)]',
  ghost: 'text-fg-muted hover:bg-hover hover:text-fg',
  ai: 'bg-ai/12 text-ai ring-1 ring-ai/35 hover:bg-ai/20',
}
export function Button({ tone = 'default', size = 'md', className = '', ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: Tone; size?: 'sm' | 'md' | 'lg' }) {
  const sz = size === 'sm' ? 'h-7 px-2.5 text-xs gap-1.5' : size === 'lg' ? 'h-11 px-4 text-[15px] gap-2' : 'h-8 px-3 text-[13px] gap-1.5'
  return <button {...p} className={`inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-md font-medium transition-[background,color,filter] duration-150 disabled:pointer-events-none disabled:opacity-40 ${sz} ${TONE[tone]} ${className}`} />
}

// Метка приоритета: цветная полоска + текст, без заливки «леденцом»
export function PriorityTag({ p, compact = false }: { p: number; compact?: boolean }) {
  const color = p === 1 ? 'var(--color-p1)' : p === 2 ? 'var(--color-p2)' : 'var(--color-p3)'
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium" style={{ color }}>
      <span className="h-3 w-[3px] rounded-full" style={{ background: color }} />
      {compact ? `P${p}` : `P${p} · ${p === 1 ? 'угроза жизни' : p === 2 ? 'срочно' : 'не срочно'}`}
    </span>
  )
}

export function Dot({ color, className = '' }: { color: string; className?: string }) {
  return <span className={`inline-block size-2 shrink-0 rounded-full ${className}`} style={{ background: color }} />
}

export function Empty({ icon, title, hint, action }: { icon?: ReactNode; title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="grid h-full place-items-center p-8 text-center">
      <div className="max-w-xs">
        {icon && <div className="mx-auto mb-3 grid size-10 place-items-center rounded-full bg-raised text-fg-faint">{icon}</div>}
        <p className="text-sm text-fg-muted">{title}</p>
        {hint && <p className="mt-1 text-[13px] leading-relaxed text-fg-faint">{hint}</p>}
        {action && <div className="mt-4">{action}</div>}
      </div>
    </div>
  )
}
