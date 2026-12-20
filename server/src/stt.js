import WebSocket from 'ws';

const KEY = process.env.ELEVENLABS_API_KEY;
const MODEL = process.env.ELEVENLABS_STT_MODEL || 'scribe_v3_live';
export const sttEnabled = () => Boolean(KEY);

// Журнал событий распознавания для диагностики (без ключей и без текста разговоров)
export const sttLog = [];
function log(event, extra = {}) {
  sttLog.push({ t: new Date().toISOString(), event, ...extra });
  if (sttLog.length > 60) sttLog.shift();
}

// Потоковое распознавание речи: браузер шлёт PCM 16 кГц моно, сервер пересылает в ElevenLabs.
// Ключ API никогда не уходит в браузер.
export function createSttSession({ lang = 'uz', onFinal, onPartial, onError, accurate = process.env.STT_ACCURATE === 'on' }) {
  const params = new URLSearchParams({
    model_id: MODEL,
    audio_format: 'pcm_16000',
    commit_strategy: 'vad',
    // Через сколько секунд тишины фраза считается законченной: меньше значит быстрее ответ
    vad_silence_threshold_secs: process.env.STT_SILENCE_SECS || '0.8',
    // Язык задаётся жёстко: при автоопределении узбекская речь иногда распознаётся как русская
    language_code: lang === 'ru' ? (process.env.STT_LANG_RU || 'ru') : (process.env.STT_LANG_UZ || 'uz'),
  });
  // Подсказка распознавателю: слова, которые часто звучат в экстренных звонках (до 100 слов, до 1000 символов)
  const KEYTERMS_UZ = ['avariya', 'yo‘lda', 'yong‘in', 'tez yordam', 'pichoq', 'qon', 'nafas', 'hushidan ketdi', 'gaz hidi', 'o‘g‘irlik', 'firibgar', 'karta',
    'mashina urib ketdi', 'yiqilib tushdi', 'politsiya', 'viloyati', 'tumani', 'mahallasi', 'ko‘chasi', 'kvartal', 'uy',
    'Toshkent', 'Farg‘ona', 'Andijon', 'Namangan', 'Samarqand', 'Buxoro', 'Navoiy', 'Qashqadaryo', 'Surxondaryo', 'Jizzax', 'Sirdaryo', 'Xorazm', 'Qoraqalpog‘iston',
    'Chilonzor', 'Yunusobod', 'Sergeli', 'Mirzo Ulug‘bek', 'Yakkasaroy', 'Yashnobod', 'Olmazor', 'Shayxontohur', 'Uchtepa', 'Mirobod', 'Bektemir', 'Yangihayot',
    'Quva', 'Quvasoy', 'Marg‘ilon', 'Qo‘qon', 'Rishton', 'Chorsu'];
  const KEYTERMS_RU = ['авария', 'ДТП', 'пожар', 'скорая', 'нож', 'кровь', 'без сознания', 'запах газа', 'кража', 'мошенник', 'карта', 'район', 'область', 'улица', 'квартал', 'дом',
    'Ташкент', 'Фергана', 'Андижан', 'Наманган', 'Самарканд', 'Бухара', 'Чиланзар', 'Юнусабад', 'Сергели', 'Мирзо-Улугбек', 'Яккасарай', 'Алмазар', 'Чорсу'];
  if (process.env.STT_KEYTERMS !== 'off') for (const k of lang === 'ru' ? KEYTERMS_RU : KEYTERMS_UZ) params.append('keyterms', k);
  let ws;
  const queue = [];
  let closed = false;
  let chunks = 0;
  // Звук текущей фразы: после её завершения отправляем в точную (не потоковую) модель
  let utter = [];
  let utterBytes = 0;
  // Принудительное завершение фразы: если промежуточный текст не меняется ~0.9 с, фиксируем его,
  // не дожидаясь тишины (при фоновом шуме тишины может не быть вовсе)
  let partial = '', partialAt = 0, forced = false;
  const STABLE_MS = Number(process.env.STT_STABLE_MS || 900);
  const timer = setInterval(() => {
    if (closed || !partial || forced || Date.now() - partialAt < STABLE_MS) return;
    if (ws?.readyState !== 1) return;
    forced = true;
    try {
      ws.send(JSON.stringify({ message_type: 'input_audio_chunk', audio_base_64: Buffer.alloc(320).toString('base64'), commit: true, sample_rate: 16000 }));
      log('forced_commit', { chars: partial.length });
    } catch (e) { log('send_failed', { error: e.message }); }
  }, 150);

  // Подключение с автоматическим восстановлением: если ElevenLabs оборвал связь посреди звонка,
  // переподключаемся (до 3 раз), иначе распознавание молча остановится
  let reconnects = 0;
  const url = `wss://api.elevenlabs.io/v1/speech-to-text/realtime?${params}`;
  function connect() {
    try {
      ws = new WebSocket(url, { headers: { 'xi-api-key': KEY } });
    } catch (e) { log('create_failed', { error: e.message }); onError?.(e.message); return; }
    ws.on('open', () => { log(reconnects ? 'reconnected' : 'open', { lang: params.get('language_code'), model: MODEL }); while (queue.length && ws.readyState === 1) ws.send(queue.shift()); });
    ws.on('unexpected-response', (req, res) => {
      let body = '';
      res.on('data', (d) => { body += d; });
      res.on('end', () => { log('rejected', { status: res.statusCode, body: body.slice(0, 300) }); if (res.statusCode < 500) onError?.(`STT rejected ${res.statusCode}`); });
    });
    ws.on('message', (raw) => {
      let m; try { m = JSON.parse(raw.toString()); } catch { return; }
      if (m.message_type === 'partial_transcript') {
        if (m.text && m.text !== partial) { partial = m.text; partialAt = Date.now(); forced = false; onPartial?.(m.text); }
        if (!m.text) partial = '';
      }
      else if (m.message_type === 'committed_transcript') {
        partial = ''; forced = false;
        const pcm = Buffer.concat(utter); utter = []; utterBytes = 0;
        if (!m.text?.trim()) return;
        log('committed', { chars: m.text.length, ...levels(pcm) });
        if (!accurate || pcm.length < 3200) return onFinal?.(m.text.trim());
        const t0 = Date.now();
        transcribeAccurate(pcm, lang).then((text) => {
          log('accurate', { ms: Date.now() - t0, ok: Boolean(text) });
          onFinal?.((text || m.text).trim());
        });
      }
      else if (m.message_type) {
        log('message', { type: m.message_type, detail: JSON.stringify(m).slice(0, 300) });
      }
    });
    ws.on('error', (e) => { log('error', { error: e.message }); });
    ws.on('close', (code, reason) => {
      log('close', { code, reason: reason?.toString().slice(0, 200), chunks });
      if (!closed && reconnects < 3) { reconnects++; setTimeout(() => !closed && connect(), 300); }
      else if (!closed) { clearInterval(timer); onError?.('STT connection lost'); }
    });
  }
  connect();

  return {
    sendAudio(buf) {
      if (closed) return;
      chunks++;
      if (utterBytes < 16000 * 2 * 30) { utter.push(Buffer.from(buf)); utterBytes += buf.byteLength; }
      const msg = JSON.stringify({ message_type: 'input_audio_chunk', audio_base_64: Buffer.from(buf).toString('base64'), commit: false, sample_rate: 16000 });
      try {
        if (ws?.readyState === 1) ws.send(msg);
        else if (queue.length < 50) queue.push(msg);
      } catch (e) { log('send_failed', { error: e.message }); }
    },
    close() { closed = true; clearInterval(timer); try { ws?.close(); } catch {} },
  };
}

// ---------- Точное распознавание законченной фразы (Scribe, не потоковый) ----------
export function pcmToWav(pcm, rate = 16000) {
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVE', 8); h.write('fmt ', 12);
  h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(rate, 24);
  h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

export async function transcribeAccurate(audio, lang = 'uz', { wav = true, mime = 'audio/wav', code } = {}) {
  if (!KEY) return null;
  try {
    const form = new FormData();
    form.append('model_id', process.env.ELEVENLABS_STT_BATCH_MODEL || 'scribe_v2');
    form.append('language_code', code || (lang === 'ru' ? 'rus' : 'uzb'));
    form.append('tag_audio_events', 'true');
    form.append('file', new Blob([wav ? pcmToWav(audio) : audio], { type: mime }), wav ? 'utterance.wav' : 'utterance.bin');
    const res = await fetch('https://api.elevenlabs.io/v1/speech-to-text', { method: 'POST', headers: { 'xi-api-key': KEY }, body: form, signal: AbortSignal.timeout(6000) });
    if (!res.ok) { log('accurate_error', { status: res.status, body: (await res.text()).slice(0, 200) }); return null; }
    const data = await res.json();
    return data.text || null;
  } catch (e) { log('accurate_error', { error: e.message }); return null; }
}

// Уровень звука фразы: длительность, средняя громкость, пик, доля перегруза и тишины
function levels(pcm) {
  const n = Math.floor(pcm.length / 2);
  if (!n) return {};
  let sum = 0, peak = 0, clip = 0, quiet = 0;
  for (let i = 0; i < n; i++) {
    const v = Math.abs(pcm.readInt16LE(i * 2)) / 32768;
    sum += v * v; if (v > peak) peak = v; if (v > 0.98) clip++; if (v < 0.01) quiet++;
  }
  return { sec: +(n / 16000).toFixed(1), rms: +Math.sqrt(sum / n).toFixed(3), peak: +peak.toFixed(2), clipPct: +(100 * clip / n).toFixed(1), silentPct: Math.round(100 * quiet / n) };
}
