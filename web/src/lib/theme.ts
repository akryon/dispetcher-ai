import { useEffect, useState } from 'react'

export type Theme = 'dark' | 'light'
const KEY = 'dispetcher.theme.v2'
const read = (): Theme => { try { return localStorage.getItem(KEY) === 'dark' ? 'dark' : 'light' } catch { return 'light' } }
const apply = (t: Theme) => { document.documentElement.dataset.theme = t }
apply(read())

const listeners = new Set<(t: Theme) => void>()
export function setTheme(t: Theme) {
  try { localStorage.setItem(KEY, t) } catch { /* приватный режим */ }
  apply(t)
  listeners.forEach((f) => f(t))
}
export function useTheme(): [Theme, (t: Theme) => void] {
  const [t, set] = useState<Theme>(read)
  useEffect(() => { listeners.add(set); return () => { listeners.delete(set) } }, [])
  return [t, setTheme]
}
