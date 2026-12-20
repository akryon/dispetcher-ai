import { useEffect, useRef, useState, useCallback } from 'react'
import type { Snapshot } from './types'

export function wsUrl(role: string) {
  const proto = location.protocol === 'https:' ? 'wss' : 'ws'
  return `${proto}://${location.host}/ws?role=${role}`
}

// Живое состояние для пульта: сервер присылает снимок при каждом изменении.
export function useLive(role: 'operator' | 'supervisor') {
  const [snap, setSnap] = useState<Snapshot | null>(null)
  const [online, setOnline] = useState(false)
  const [caps, setCaps] = useState({ ai: false, stt: false })
  const ws = useRef<WebSocket | null>(null)

  useEffect(() => {
    let stop = false
    let retry: ReturnType<typeof setTimeout>
    const connect = () => {
      const s = new WebSocket(wsUrl(role))
      ws.current = s
      s.onopen = () => setOnline(true)
      s.onclose = () => { setOnline(false); if (!stop) retry = setTimeout(connect, 1500) }
      s.onmessage = (e) => {
        const m = JSON.parse(e.data)
        if (m.type === 'snapshot') { setSnap(m.data); setCaps({ ai: m.ai, stt: m.stt }) }
      }
    }
    connect()
    return () => { stop = true; clearTimeout(retry); ws.current?.close() }
  }, [role])

  const send = useCallback((msg: Record<string, unknown>) => {
    if (ws.current?.readyState === 1) ws.current.send(JSON.stringify(msg))
  }, [])

  return { snap, online, caps, send }
}

export function useNow(ms = 1000) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), ms); return () => clearInterval(t) }, [ms])
  return now
}

export const fmtDur = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000))
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}
export const fmtTime = (t: number) => new Date(t).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })
