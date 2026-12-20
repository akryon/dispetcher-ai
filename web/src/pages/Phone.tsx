import { useEffect, useRef, useState } from 'react'
import { Bot, Headset, MapPin, MessageSquareText, Mic, PhoneOff, Send, User } from 'lucide-react'
import { wsUrl, fmtDur, useNow } from '../lib/live'
import type { Line } from '../lib/types'

type Gps = { lat: number; lng: number; accuracy: number } | null

// Страница «телефона» для демо: звонок в 112 из браузера телефона.
// Звук идёт на наш сервер, распознаётся и появляется на пульте оператора.
export default function Phone() {
  const [lang, setLang] = useState<'uz' | 'ru'>('uz')
  const [phase, setPhase] = useState<'idle' | 'calling' | 'live' | 'ended'>('idle')
  const [status, setStatus] = useState('')
  const [lines, setLines] = useState<Line[]>([])
  const [partial, setPartial] = useState('')
  const [gps, setGps] = useState<Gps>(null)
  const [stt, setStt] = useState(false)
  const [text, setText] = useState('')
  const [started, setStarted] = useState(0)
  const [showText, setShowText] = useState(false)
  const [aiTalking, setAiTalking] = useState(false)
  const ws = useRef<WebSocket | null>(null)
  const audio = useRef<{ ctx: AudioContext; stream: MediaStream; node: ScriptProcessorNode } | null>(null)
  const speaking = useRef(false)
  const player = useRef<HTMLAudioElement | null>(null)
  const now = useNow()
  const T = TXT[lang]

  useEffect(() => { fetch('/api/health').then((r) => r.json()).then((h) => setStt(Boolean(h.stt))).catch(() => {}) }, [])

  const getGps = () => new Promise<Gps>((resolve) => {
    if (!navigator.geolocation) return resolve(null)
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: Math.round(p.coords.accuracy) }),
      () => resolve(null), { enableHighAccuracy: true, timeout: 6000 })
  })

  // Голос ИИ: пока он говорит, микрофон не передаёт звук, чтобы система не расшифровала саму себя
  const playAi = (b64: string, mime: string) => {
    const a = player.current ?? new Audio()
    player.current = a
    a.src = `data:${mime};base64,${b64}`
    speaking.current = true; setAiTalking(true)
    a.onended = a.onerror = () => { speaking.current = false; setAiTalking(false) }
    a.play().catch(() => { speaking.current = false; setAiTalking(false) })
  }

  const startMic = (sock: WebSocket, stream: MediaStream) => {
    // Не все телефоны дают 16 кГц напрямую, поэтому при необходимости пересчитываем частоту
    let ctx: AudioContext
    try { ctx = new AudioContext({ sampleRate: 16000 }) } catch { ctx = new AudioContext() }
    ctx.resume().catch(() => {})
    const ratio = ctx.sampleRate / 16000
    const src = ctx.createMediaStreamSource(stream)
    const node = ctx.createScriptProcessor(4096, 1, 1)
    node.onaudioprocess = (e) => {
      const f = e.inputBuffer.getChannelData(0)
      const n = Math.floor(f.length / ratio)
      const pcm = new Int16Array(n)
      if (!speaking.current) {
        for (let i = 0; i < n; i++) {
          const a = Math.floor(i * ratio), b = Math.min(f.length, Math.floor((i + 1) * ratio))
          let sum = 0
          for (let j = a; j < b; j++) sum += f[j]
          pcm[i] = Math.max(-1, Math.min(1, sum / Math.max(1, b - a))) * 0x7fff
        }
      }
      if (sock.readyState === 1) sock.send(pcm.buffer)
    }
    src.connect(node); node.connect(ctx.destination)
    audio.current = { ctx, stream, node }
  }

  const call = async () => {
    player.current = new Audio(); player.current.play().catch(() => {})
    setPhase('calling')
    // Сначала доступ к микрофону, и только потом соединение: так приветствие слышно целиком
    let stream: MediaStream | null = null
    if (stt) {
      setStatus(T.micAsk)
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } }) }
      catch { setStatus(T.noMic) }
    }
    setStatus(T.connecting)
    const sock = new WebSocket(wsUrl('phone'))
    ws.current = sock
    // Геолокация определяется параллельно и досылается, звонок не ждёт её
    getGps().then((g) => { setGps(g); if (g && sock.readyState === 1) sock.send(JSON.stringify({ type: 'call.gps', gps: g })) })
    sock.onopen = () => {
      if (stream) startMic(sock, stream)
      sock.send(JSON.stringify({ type: 'call.start', lang, gps: null }))
      setPhase('live'); setStarted(Date.now()); setStatus('')
    }
    sock.onmessage = (e) => {
      const m = JSON.parse(e.data)
      if (m.type === 'call') { setLines(m.data.transcript); setPartial('') }
      if (m.type === 'partial') setPartial(m.text)
      if (m.type === 'audio') playAi(m.data, m.mime)
      if (m.type === 'stt.error') { setStt(false); setShowText(true) }
    }
    sock.onclose = () => setPhase((p) => (p === 'live' ? 'ended' : p))
  }

  const hangup = () => {
    ws.current?.send(JSON.stringify({ type: 'call.end' }))
    ws.current?.close()
    audio.current?.stream.getTracks().forEach((t) => t.stop()); audio.current?.ctx.close()
    setPhase('ended')
  }

  const sendText = (e: React.FormEvent) => {
    e.preventDefault()
    if (text.trim()) { ws.current?.send(JSON.stringify({ type: 'call.text', text })); setText('') }
  }

  return (
    <div className="mx-auto flex h-full max-w-md flex-col bg-ink-950 px-5 py-6">
      <div className="mb-4 flex items-center justify-between text-sm">
        <span className="font-semibold">Dispetcher <span className="text-rose-400">AI</span> · {T.demo}</span>
        <div className="flex rounded-lg bg-ink-800 p-0.5 text-xs">
          {(['uz', 'ru'] as const).map((l) => <button key={l} disabled={phase === 'live'} onClick={() => setLang(l)} className={`rounded-md px-2.5 py-1 ${lang === l ? 'bg-ink-600 text-white' : 'text-slate-400'}`}>{l === 'uz' ? 'Oʻzb' : 'Рус'}</button>)}
        </div>
      </div>

      {phase === 'idle' || phase === 'calling' ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-8 text-center">
          <p className="text-slate-300">{T.hint}</p>
          <button onClick={call} disabled={phase === 'calling'} className="relative grid size-44 place-items-center rounded-full bg-rose-500 text-5xl font-bold text-white shadow-[0_0_60px_rgba(244,63,94,.45)] transition active:scale-95 disabled:opacity-70">
            112
          </button>
          <p className="h-5 text-sm text-slate-400">{status}</p>
          <p className="text-xs text-slate-500">{T.privacy}</p>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="flex flex-col items-center pt-6 text-center">
            <div className={`relative grid size-28 place-items-center rounded-full bg-rose-500/15 text-3xl font-bold text-rose-300 ${aiTalking ? 'ring-pulse text-rose-300' : ''}`}>112</div>
            <div className="mt-4 text-lg font-medium">{phase === 'live' ? (aiTalking ? T.talking : T.onLine) : T.ended}</div>
            <div className="font-mono text-2xl text-slate-300">{fmtDur(now - started)}</div>
            <div className="mt-2 flex items-center gap-1 text-xs text-slate-500">
              <MapPin size={12} />{gps ? T.gpsOk : T.gpsNo}
            </div>
          </div>

          <div className="mt-4 min-h-0 flex-1 overflow-y-auto">
            {showText && lines.filter((l) => !(l as Line & { filler?: boolean }).filler).map((l, i) => (
              <div key={i} className={`mb-2 flex gap-2 ${l.role === 'caller' ? 'flex-row-reverse' : ''}`}>
                <span className="mt-1 text-slate-400">{l.role === 'caller' ? <User size={14} /> : l.role === 'ai' ? <Bot size={14} /> : <Headset size={14} />}</span>
                <div className={`rounded-2xl px-3 py-2 text-sm ${l.role === 'caller' ? 'bg-rose-500/15' : 'bg-white/5'}`}>{l.text}</div>
              </div>
            ))}
            {showText && partial && <div className="text-right text-sm italic text-slate-400">{partial}…</div>}
          </div>

          {phase === 'live' && (
            <>
              {!stt && (
                <form onSubmit={sendText} className="mt-3 flex gap-2">
                  <input value={text} onChange={(e) => setText(e.target.value)} placeholder={T.typeHere} className="flex-1 rounded-xl bg-ink-800 px-3 py-3 text-sm outline-none ring-1 ring-white/10" />
                  <button className="grid w-12 place-items-center rounded-xl bg-cyan-500 text-cyan-950" aria-label="Send"><Send size={18} /></button>
                </form>
              )}
              <div className="mt-4 flex items-center justify-center gap-6">
                <button onClick={() => setShowText((v) => !v)} aria-pressed={showText} className={`grid size-14 place-items-center rounded-full ${showText ? 'bg-white text-ink-950' : 'bg-ink-800 text-slate-300'}`} aria-label={T.textToggle}><MessageSquareText size={22} /></button>
                <button onClick={hangup} className="grid size-16 place-items-center rounded-full bg-rose-600 text-white" aria-label={T.hangup}><PhoneOff size={26} /></button>
                <span className={`grid size-14 place-items-center rounded-full ${stt ? 'bg-emerald-500/15 text-emerald-300' : 'bg-ink-800 text-slate-500'}`}><Mic size={22} /></span>
              </div>
            </>
          )}
          {phase === 'ended' && <button onClick={() => { setLines([]); setPhase('idle') }} className="mt-3 rounded-2xl bg-ink-800 py-3 text-slate-200">{T.again}</button>}
        </div>
      )}
    </div>
  )
}

const TXT = {
  uz: {
    demo: 'demo', hint: 'Favqulodda vaziyatda tugmani bosing va nima bo‘lganini ayting', locating: 'Joylashuv aniqlanmoqda…', connecting: 'Ulanmoqda…', micAsk: 'Mikrofonga ruxsat bering…',
    noMic: 'Mikrofonga ruxsat berilmadi', onLine: 'Liniyada', talking: 'Gapirmoqda…', textToggle: 'Matnni ko‘rsatish', ended: 'Qo‘ng‘iroq tugadi', gpsOk: 'Joylashuv yuborildi', gpsNo: 'Joylashuv yo‘q',
    listening: 'tinglanmoqda', typeHere: 'Nima bo‘ldi? (matn rejimi)', hangup: 'Tugatish', again: 'Yana qo‘ng‘iroq qilish',
    privacy: 'Bu hakaton uchun demo-sahifa. Haqiqiy favqulodda holatda 112 raqamiga qo‘ng‘iroq qiling.',
  },
  ru: {
    demo: 'демо', hint: 'В экстренной ситуации нажмите кнопку и расскажите, что случилось', locating: 'Определяем местоположение…', connecting: 'Соединение…', micAsk: 'Разрешите доступ к микрофону…',
    noMic: 'Нет доступа к микрофону', onLine: 'На линии', talking: 'Говорит…', textToggle: 'Показать текст', ended: 'Звонок завершён', gpsOk: 'Местоположение передано', gpsNo: 'Без местоположения',
    listening: 'слушаем', typeHere: 'Что случилось? (текстовый режим)', hangup: 'Завершить', again: 'Позвонить ещё раз',
    privacy: 'Это демо-страница для хакатона. В реальной экстренной ситуации звоните 112.',
  },
}
