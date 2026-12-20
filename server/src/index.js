import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import * as store from './store.js';
import { SCRIPTS, playScript } from './demo.js';
import { seedShift } from './seed.js';
import { aiEnabled } from './extract.js';
import { createSttSession, sttEnabled, sttLog, transcribeAccurate } from './stt.js';
import { synthesize, synthesizePcm, ttsEnabled } from './tts.js';
import { login, validToken, requireOperator, admitCall, releaseCall } from './security.js';
import { forecast } from './forecast.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '100kb' }));

// Базовые заголовки безопасности
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'microphone=(self), geolocation=(self), camera=()');
  next();
});

// demoAccess: пока пароль не задан в настройках сервера, страница входа показывает демо-пароль для жюри
app.get('/api/health', (req, res) => res.json({ ok: true, ai: aiEnabled(), stt: sttEnabled(), tts: ttsEnabled(), demoAccess: process.env.OPERATOR_PASSWORD ? null : 'dispetcher2026' }));
app.get('/api/scripts', (req, res) => res.json(SCRIPTS.map(({ id, label, lang }) => ({ id, label, lang }))));
app.post('/api/login', (req, res) => {
  const r = login(req, req.body?.password);
  res.status(r.ok ? 200 : 401).json(r);
});
app.get('/api/session', (req, res) => res.json({ ok: validToken(String(req.headers.authorization || '').replace(/^Bearer /, '')) }));
app.get('/api/forecast', requireOperator, (req, res) => res.json(forecast()));
app.get('/api/debug/stt', requireOperator, (req, res) => res.json(sttLog));
// Самопроверка распознавания: голос ИИ произносит фиксированные фразы, сравниваем модели и коды языка
const SELFTEST = ['Ko‘chada uy yonyapti', 'Yo‘lda avariya bo‘ldi, odam yaralandi', 'Farg‘ona viloyati, Quva tumani, Mustaqillik ko‘chasi'];
app.get('/api/debug/stt-selftest', requireOperator, async (req, res) => {
  const out = [];
  for (const phrase of SELFTEST) {
    const pcm = await synthesizePcm(phrase);
    if (!pcm) { out.push({ phrase, error: 'tts' }); continue; }
    const row = { phrase };
    for (const code of ['uzb', 'uz']) row[`batch_${code}`] = await transcribeAccurate(pcm, 'uz', { code });
    row.realtime = await new Promise((resolve) => {
      let got = '';
      const sess = createSttSession({ lang: 'uz', accurate: false, onFinal: (t) => { got += t + ' '; }, onPartial: () => {}, onError: () => {} });
      let i = 0;
      const tick = setInterval(() => {
        if (i < pcm.length) { sess.sendAudio(pcm.subarray(i, i + 8192)); i += 8192; }
        else if (i < pcm.length + 16000 * 2 * 2) { sess.sendAudio(Buffer.alloc(8192)); i += 8192; }
        else { clearInterval(tick); setTimeout(() => { sess.close(); resolve(got.trim()); }, 2500); }
      }, 100);
    });
    out.push(row);
  }
  res.json(out);
});
app.get('/api/audit/verify', requireOperator, (req, res) => res.json(store.verifyAudit()));

const dist = path.resolve(__dirname, '../../web/dist');
app.use(express.static(dist));
app.get(/^\/(?!api|ws).*/, (req, res) => res.sendFile(path.join(dist, 'index.html')));

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 512 * 1024 });

// Роли: operator / supervisor видят всё состояние; phone видит только свой звонок.
// Для демо роль задаётся при подключении; в пилоте здесь вход через учётные записи МВД.
wss.on('connection', (ws, req) => {
  const url = new URL(req.url, 'http://x');
  const role = ['operator', 'supervisor', 'phone'].includes(url.searchParams.get('role')) ? url.searchParams.get('role') : 'phone';
  // Пульт оператора только после входа; звонить (role=phone) может любой
  if (role !== 'phone' && !validToken(url.searchParams.get('token'))) {
    // Сообщение + закрытие: через прокси хостинга код закрытия иногда не доходит
    ws.send(JSON.stringify({ type: 'auth.failed' })); ws.close(4401, 'auth'); setTimeout(() => ws.terminate(), 1000); return;
  }
  let admitted = false;
  let myCallId = null;
  let stt = null;
  const send = (msg) => ws.readyState === 1 && ws.send(JSON.stringify(msg));

  let unsub = () => {};
  if (role !== 'phone') {
    send({ type: 'snapshot', data: store.snapshot(), ai: aiEnabled(), stt: sttEnabled() });
    unsub = store.subscribe((snap) => send({ type: 'snapshot', data: snap, ai: aiEnabled(), stt: sttEnabled() }));
  } else {
    const u1 = store.subscribe(() => {
      const c = myCallId && store.byId(myCallId);
      if (c) send({ type: 'call', data: { id: c.id, status: c.status, closedBy: c.closedBy, transcript: c.transcript.filter((l) => !l.filler && !l.hold) } });
    });
    // Голос ИИ-помощника: синтезируем и отправляем на телефон звонящего
    const u2 = store.onAiSay(async (callId, text) => {
      if (callId !== myCallId || !ttsEnabled()) return;
      const audio = await synthesize(spoken(text, store.byId(callId)?.lang));
      if (audio) send({ type: 'audio', mime: 'audio/mpeg', data: audio });
    });
    unsub = () => { u1(); u2(); };
  }

  ws.on('message', (raw, isBinary) => {
    if (isBinary) { stt?.sendAudio(raw); return; }
    let m; try { m = JSON.parse(raw.toString()); } catch { return; }
    const operatorOnly = role === 'operator' || role === 'supervisor';
    switch (m.type) {
      // ---- телефон ----
      case 'call.start': {
        if (role !== 'phone' || myCallId) return;
        if (!admitCall(req)) { send({ type: 'rejected', reason: 'busy' }); ws.close(4429, 'rate'); return; }
        admitted = true;
        const gps = valid(m.gps) ? { lat: +m.gps.lat, lng: +m.gps.lng, accuracy: m.gps.accuracy } : null;
        const call = store.createCall({ source: 'web-phone', lang: m.lang === 'ru' ? 'ru' : 'uz', gps, label: 'Звонок с телефона' });
        myCallId = call.id;
        send({ type: 'call', data: { id: call.id, status: call.status, transcript: call.transcript } });
        // Приветствие ИИ создаётся вместе со звонком, поэтому его голос досылаем отдельно
        const greet = call.transcript.find((l) => l.role === 'ai');
        if (greet && ttsEnabled()) synthesize(spoken(greet.text, call.lang)).then((audio) => audio && send({ type: 'audio', mime: 'audio/mpeg', data: audio }));
        if (sttEnabled()) {
          stt = createSttSession({
            lang: call.lang,
            onFinal: (text) => store.addLine(call.id, 'caller', text),
            onPartial: (text) => { send({ type: 'partial', text }); store.setPartial(call.id, text); },
            onError: (e) => send({ type: 'stt.error', message: String(e) }),
          });
        }
        return;
      }
      case 'call.gps': if (myCallId && valid(m.gps)) store.setGps(myCallId, { lat: +m.gps.lat, lng: +m.gps.lng, accuracy: m.gps.accuracy }); return;
      case 'call.text': if (myCallId) store.addLine(myCallId, 'caller', String(m.text).slice(0, 1000)); return;
      case 'call.end': if (myCallId) { stt?.close(); store.endCall(myCallId, 'caller'); myCallId = null; } return;
      case 'ping': return; // сигнал «пульт открыт»: не даёт бесплатному серверу уснуть во время демо
      // ---- оператор / начальник смены ----
      case 'call.answer': if (operatorOnly) store.answerCall(m.id); return;
      case 'operator.say': if (operatorOnly) { const t = String(m.text).slice(0, 500); store.addLine(m.id, 'operator', t); if (store.byId(m.id)?.source === 'web-phone') store.speakTo(m.id, t); } return;
      case 'card.edit': if (operatorOnly) store.editCard(m.id, sanitizePatch(m.patch)); return;
      case 'call.confirm': if (operatorOnly) store.confirmCall(m.id); return;
      case 'call.merge': if (operatorOnly) store.mergeCall(m.id, m.incidentId); return;
      case 'call.end.operator': if (operatorOnly) store.endCall(m.id); return;
      case 'demo.play': if (operatorOnly) playScript(m.id); return;
      case 'zone.create': if (operatorOnly) store.createZone({ incidentId: m.incidentId, radius: Math.min(+m.radius || 1000, 5000) }); return;
      case 'zone.close': if (operatorOnly) store.closeZone(m.id); return;
      case 'settings': if (operatorOnly) store.setSettings({ aiFirstLine: Boolean(m.aiFirstLine) }); return;
      case 'tdos.simulate': if (operatorOnly) store.simulateTdos(); return;
    }
  });
  ws.on('close', () => { unsub(); stt?.close(); if (admitted) releaseCall(); if (myCallId) store.endCall(myCallId, 'caller'); });
});

// Как произносить номер «112»: на экране цифры, голосом словами (вариант выбирается на /api/tts-preview)
export const SPEECH_112 = { uz: process.env.SPEECH_112_UZ || 'Yuz o‘n ikki', ru: process.env.SPEECH_112_RU || 'Сто двенадцать' };
function spoken(text, lang) { return String(text).replace(/\b112\b/g, lang === 'ru' ? SPEECH_112.ru : SPEECH_112.uz); }

// Прослушивание вариантов приветствия. Только фиксированный список фраз, произвольный текст не принимается.
const GREETING_VARIANTS = [
  'Yuz o‘n ikki, eshitaman. Nima bo‘ldi?',
  'Bir yuz o‘n ikki, eshitaman. Nima bo‘ldi?',
  'Bir, bir, ikki. Eshitaman, nima bo‘ldi?',
  'Favqulodda xizmat, eshitaman. Nima bo‘ldi?',
  'Assalomu alaykum, yuz o‘n ikki xizmati. Nima bo‘ldi?',
  'Сто двенадцать, слушаю. Что случилось?',
];
app.get('/api/tts-preview', async (req, res) => {
  const v = Number(req.query.v);
  if (!Number.isInteger(v) || !GREETING_VARIANTS[v - 1]) {
    return res.type('html').send(`<meta charset="utf-8"><meta name="viewport" content="width=device-width"><body style="font:16px system-ui;background:#0b1220;color:#e2e8f0;padding:20px">
      <h2>Варианты приветствия</h2>${GREETING_VARIANTS.map((t, i) => `<p><b>${i + 1}.</b> ${t}<br><audio controls preload="none" src="/api/tts-preview?v=${i + 1}"></audio></p>`).join('')}</body>`);
  }
  const audio = await synthesize(GREETING_VARIANTS[v - 1]);
  if (!audio) return res.status(503).send('TTS недоступен');
  res.type('audio/mpeg').send(Buffer.from(audio, 'base64'));
});

function valid(g) { return g && Number.isFinite(+g.lat) && Number.isFinite(+g.lng) && Math.abs(+g.lat) <= 90 && Math.abs(+g.lng) <= 180; }
const EDITABLE = ['title', 'category', 'priority', 'services', 'summary', 'address_text', 'operator_note'];
function sanitizePatch(p = {}) {
  const out = {};
  for (const k of EDITABLE) if (k in p) out[k] = typeof p[k] === 'string' ? p[k].slice(0, 300) : p[k];
  return out;
}

// Защита от падения: ошибка в одном звонке не должна обрывать все остальные
process.on('uncaughtException', (e) => console.error('[uncaught]', e));
process.on('unhandledRejection', (e) => console.error('[unhandled]', e));

seedShift();
// Заранее озвучиваем типовые фразы, чтобы ИИ отвечал без задержки
if (ttsEnabled()) (async () => { for (const t of store.allPhrases()) await synthesize(spoken(t, /[а-я]/i.test(t) ? 'ru' : 'uz')); console.log('[tts] фразы озвучены заранее'); })();
store.audit('system', 'server.started', { ai: aiEnabled(), stt: sttEnabled() });
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Dispetcher AI: http://localhost:${PORT}  (ИИ: ${aiEnabled() ? 'Claude' : 'правила'}, речь: ${sttEnabled() ? 'ElevenLabs' : 'нет ключа'})`));
