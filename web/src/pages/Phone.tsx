import { useEffect, useRef, useState } from 'react'
import { MapPin, MessageSquareText, Mic, PhoneOff, Send } from 'lucide-react'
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
  const [rejected, setRejected] = useState(false)
  const endAfterAudio = useRef(false)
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
    a.onended = a.onerror = () => { speaking.current = false; setAiTalking(false); if (endAfterAudio.current) hangup() }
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
    setRejected(false); endAfterAudio.current = false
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
      if (m.type === 'call') {
        setLines(m.data.transcript); setPartial('')
        // ИИ дал справку и закрыл звонок: кладём трубку, когда договорит
        if (m.data.status === 'closed' && m.data.closedBy === 'ai') { endAfterAudio.current = true; if (!speaking.current) setTimeout(() => !speaking.current && hangup(), 4000) }
      }
      if (m.type === 'rejected') { setRejected(true); setPhase('idle'); setStatus('') }
      if (m.type === 'partial') setPartial(m.text)
      if (m.type === 'audio') playAi(m.data, m.mime)
      if (m.type === 'stt.error') { setStt(false); setShowText(true) }
    }
    sock.onclose = () => { setPhase((p) => (p === 'live' ? 'ended' : p)); audio.current?.stream.getTracks().forEach((t) => t.stop()) }
  }

  function hangup() {
    endAfterAudio.current = false
    if (ws.current?.readyState === 1) ws.current.send(JSON.stringify({ type: 'call.end' }))
    ws.current?.close()
    audio.current?.stream.getTracks().forEach((t) => t.stop()); audio.current?.ctx.close().catch(() => {}); audio.current = null
    setPhase((p) => (p === 'idle' ? p : 'ended'))
  }

  const sendText = (e: React.FormEvent) => {
    e.preventDefault()
    if (text.trim()) { ws.current?.send(JSON.stringify({ type: 'call.text', text })); setText('') }
  }

  const visible = lines.filter((l) => !l.filler && !l.hold)
  const last = [...visible].reverse().find((l) => l.role !== 'caller')

  return (
    <div className="mx-auto flex h-full max-w-md flex-col px-6 pb-8 pt-5">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-2 text-[13px] text-fg-muted">
          <span className="num rounded-[4px] border border-p1/60 px-1 text-[10px] font-semibold leading-4 text-p1">112</span>{T.demo}
        </span>
        <div className="flex rounded-md p-0.5 ring-1 ring-line-strong" role="radiogroup" aria-label="Til / Язык">
          {(['uz', 'ru'] as const).map((l) => (
            <button key={l} role="radio" aria-checked={lang === l} disabled={phase === 'live'} onClick={() => setLang(l)}
              className={`h-7 rounded px-3 text-xs ${lang === l ? 'bg-hover text-fg' : 'text-fg-faint'}`}>{l === 'uz' ? 'Oʻzbekcha' : 'Русский'}</button>
          ))}
        </div>
      </div>

      {phase === 'idle' || phase === 'calling' ? (
        <div className="flex flex-1 flex-col items-center justify-center text-center">
          <p className="max-w-[260px] text-[15px] leading-relaxed text-fg-muted">{T.hint}</p>
          <button onClick={call} disabled={phase === 'calling'} aria-label={T.callBtn}
            className="mt-12 grid size-40 place-items-center rounded-full bg-p1 text-white shadow-[0_0_0_10px_rgb(240_82_90/0.12),0_0_0_22px_rgb(240_82_90/0.05)] transition active:scale-95 disabled:opacity-60">
            <span className="num text-5xl font-semibold tracking-tight">112</span>
          </button>
          <p className="mt-8 h-5 text-[13px] text-fg-muted" aria-live="polite">{status || T.tap}</p>
          {rejected && <p className="mt-2 max-w-[280px] text-[13px] text-p2">{T.rejected}</p>}
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="flex flex-col items-center pt-10 text-center">
            <div className="text-[13px] text-fg-faint">{T.service}</div>
            <div className="num mt-1 text-[44px] font-semibold leading-none tracking-tight">112</div>
            <div className="num mt-3 text-lg text-fg-muted">{phase === 'live' ? fmtDur(now - started) : T.ended}</div>
            <div className={`mt-4 flex h-6 items-center gap-2 text-[13px] ${aiTalking ? 'text-ai' : 'text-fg-faint'}`} aria-live="polite">
              {phase === 'live' && (aiTalking ? <><span className="eq"><span /><span /><span /><span /></span>{T.talking}</> : <><Mic size={13} />{stt ? T.listening : T.textMode}</>)}
            </div>
            <div className="mt-1 flex items-center gap-1 text-xs text-fg-faint"><MapPin size={11} />{gps ? T.gpsOk : T.gpsNo}</div>
          </div>

          <div className="mt-6 min-h-0 flex-1 overflow-y-auto">
            {showText ? (
              <ol className="space-y-2">
                {visible.map((l, i) => (
                  <li key={i} className={`max-w-[85%] rounded-lg px-3 py-2 text-sm leading-relaxed ${l.role === 'caller' ? 'ml-auto bg-hover text-fg' : 'bg-raised text-fg-muted'}`}>{l.text}</li>
                ))}
                {partial && <li className="ml-auto max-w-[85%] px-3 text-right text-sm text-fg-faint">{partial}…</li>}
              </ol>
            ) : last && <p className="mx-auto max-w-[300px] text-center text-[15px] leading-relaxed text-fg-muted">«{last.text}»</p>}
          </div>

          {phase === 'live' && (
            <>
              {!stt && (
                <form onSubmit={sendText} className="mt-3 flex gap-2">
                  <input value={text} onChange={(e) => setText(e.target.value)} placeholder={T.typeHere} aria-label={T.typeHere} className="h-12 flex-1 rounded-lg bg-raised px-3 text-[15px] outline-none ring-1 ring-line-strong focus:ring-info/60" />
                  <button className="grid w-12 place-items-center rounded-lg bg-fg text-canvas" aria-label="Send"><Send size={18} /></button>
                </form>
              )}
              <div className="mt-6 grid grid-cols-3 items-center justify-items-center">
                <button onClick={() => setShowText((v) => !v)} aria-pressed={showText} aria-label={T.textToggle}
                  className={`grid size-14 place-items-center rounded-full transition-colors ${showText ? 'bg-fg text-canvas' : 'bg-raised text-fg-muted ring-1 ring-line-strong'}`}><MessageSquareText size={21} /></button>
                <button onClick={hangup} aria-label={T.hangup} className="grid size-[68px] place-items-center rounded-full bg-p1 text-white active:scale-95"><PhoneOff size={26} /></button>
                <span className={`grid size-14 place-items-center rounded-full ring-1 ${stt ? 'text-ok ring-ok/30' : 'text-fg-faint ring-line-strong'}`} title={stt ? T.listening : T.textMode}><Mic size={21} /></span>
              </div>
            </>
          )}
          {phase === 'ended' && <button onClick={() => { setLines([]); setPartial(''); setPhase('idle') }} className="mt-4 h-12 rounded-lg bg-raised text-[15px] text-fg ring-1 ring-line-strong">{T.again}</button>}
        </div>
      )}
      <p className="mt-6 text-center text-[11px] leading-relaxed text-fg-faint">{T.privacy}</p>
    </div>
  )
}

const TXT = {
  uz: {
    demo: 'Dispetcher AI · demo', service: 'Favqulodda xizmat', tap: 'Qo‘ng‘iroq uchun bosing', callBtn: '112 ga qo‘ng‘iroq', textMode: 'matn rejimi', rejected: 'Liniya band yoki juda ko‘p qo‘ng‘iroq. Bir daqiqadan keyin qayta urinib ko‘ring.', hint: 'Favqulodda vaziyatda tugmani bosing va nima bo‘lganini ayting', locating: 'Joylashuv aniqlanmoqda…', connecting: 'Ulanmoqda…', micAsk: 'Mikrofonga ruxsat bering…',
    noMic: 'Mikrofonga ruxsat berilmadi', onLine: 'Liniyada', talking: 'Gapirmoqda…', textToggle: 'Matnni ko‘rsatish', ended: 'Qo‘ng‘iroq tugadi', gpsOk: 'Joylashuv yuborildi', gpsNo: 'Joylashuv yo‘q',
    listening: 'tinglanmoqda', typeHere: 'Nima bo‘ldi? (matn rejimi)', hangup: 'Tugatish', again: 'Yana qo‘ng‘iroq qilish',
    privacy: 'Bu hakaton uchun demo-sahifa. Haqiqiy favqulodda holatda 112 raqamiga qo‘ng‘iroq qiling.',
  },
  ru: {
    demo: 'Dispetcher AI · демо', service: 'Экстренная служба', tap: 'Нажмите, чтобы позвонить', callBtn: 'Позвонить 112', textMode: 'текстовый режим', rejected: 'Линия перегружена или слишком много звонков подряд. Попробуйте через минуту.', hint: 'В экстренной ситуации нажмите кнопку и расскажите, что случилось', locating: 'Определяем местоположение…', connecting: 'Соединение…', micAsk: 'Разрешите доступ к микрофону…',
    noMic: 'Нет доступа к микрофону', onLine: 'На линии', talking: 'Говорит…', textToggle: 'Показать текст', ended: 'Звонок завершён', gpsOk: 'Местоположение передано', gpsNo: 'Без местоположения',
    listening: 'слушаем', typeHere: 'Что случилось? (текстовый режим)', hangup: 'Завершить', again: 'Позвонить ещё раз',
    privacy: 'Это демо-страница для хакатона. В реальной экстренной ситуации звоните 112.',
  },
}
