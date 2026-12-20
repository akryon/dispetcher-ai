import { useEffect, useRef, useState, useCallback } from 'react'
import type { Snapshot } from './types'

export function wsUrl(role: string, token?: string) {
  const proto = location.protocol === 'https:' ? 'wss' : 'ws'
  return `${proto}://${location.host}/ws?role=${role}${token ? `&token=${encodeURIComponent(token)}` : ''}`
}

// Токен оператора хранится только в этой вкладке: закрыли вкладку — нужно войти заново
const KEY = 'dispetcher.token'
export function getToken() { try { return sessionStorage.getItem(KEY) || '' } catch { return '' } }
export function setToken(t: string) { try { t ? sessionStorage.setItem(KEY, t) : sessionStorage.removeItem(KEY) } catch { /* приватный режим */ } }
export async function api<T>(path: string): Promise<T> {
  const r = await fetch(path, { headers: { authorization: `Bearer ${getToken()}` } })
  if (r.status === 401) throw new Error('auth')
  return r.json()
}

// Живое состояние для пульта: сервер присылает снимок при каждом изменении.
export function useLive(role: 'operator' | 'supervisor', token: string, onAuthFail: () => void) {
  const [snap, setSnap] = useState<Snapshot | null>(null)
  const [online, setOnline] = useState(false)
  const [caps, setCaps] = useState({ ai: false, stt: false })
  const ws = useRef<WebSocket | null>(null)

  useEffect(() => {
    if (!token) return
    let stop = false
    let retry: ReturnType<typeof setTimeout>
    let ping: ReturnType<typeof setInterval>
    const connect = () => {
      const s = new WebSocket(wsUrl(role, token))
      ws.current = s
      s.onopen = () => {
        setOnline(true)
        // Сигнал «пульт открыт»: бесплатный сервер не засыпает, пока пульт на экране
        ping = setInterval(() => s.readyState === 1 && s.send('{"type":"ping"}'), 60_000)
      }
      s.onclose = (e) => {
        setOnline(false); clearInterval(ping)
        if (e.code === 4401) { onAuthFail(); return }
        if (!stop) retry = setTimeout(connect, 1500)
      }
      s.onmessage = (e) => {
        const m = JSON.parse(e.data)
        if (m.type === 'auth.failed') { stop = true; onAuthFail(); return }
        if (m.type === 'snapshot') { setSnap(m.data); setCaps({ ai: m.ai, stt: m.stt }) }
      }
    }
    connect()
    return () => { stop = true; clearTimeout(retry); clearInterval(ping); ws.current?.close() }
  }, [role, token, onAuthFail])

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
export const fmtClock = (t: number) => new Date(t).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
