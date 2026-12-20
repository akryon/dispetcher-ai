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

// Цвет рамки интерфейса (30%)
export type Frame = 'forest' | 'graphite' | 'plum' | 'espresso' | 'petrol' | 'navy'
export const FRAMES: { id: Frame; name: string; color: string }[] = [
  { id: 'navy', name: 'Тёмно-синий', color: '#1e2a3d' },
  { id: 'forest', name: 'Хвойный', color: '#1f3a33' },
  { id: 'petrol', name: 'Морская волна', color: '#173a45' },
  { id: 'graphite', name: 'Графит', color: '#27282c' },
  { id: 'plum', name: 'Слива', color: '#2e2439' },
  { id: 'espresso', name: 'Эспрессо', color: '#2f2723' },
]
const FKEY = 'dispetcher.frame.v3'
const readFrame = (): Frame => { try { return (localStorage.getItem(FKEY) as Frame) || 'graphite' } catch { return 'graphite' } }
const applyFrame = (f: Frame) => { document.documentElement.dataset.frame = f }
applyFrame(readFrame())
const frameListeners = new Set<(f: Frame) => void>()
export function setFrame(f: Frame) {
  try { localStorage.setItem(FKEY, f) } catch { /* приватный режим */ }
  applyFrame(f); frameListeners.forEach((fn) => fn(f))
}
export function useFrame(): [Frame, (f: Frame) => void] {
  const [f, set] = useState<Frame>(readFrame)
  useEffect(() => { frameListeners.add(set); return () => { frameListeners.delete(set) } }, [])
  return [f, setFrame]
}
