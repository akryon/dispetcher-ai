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
export function createSttSession({ lang = 'uz', onFinal, onPartial, onError }) {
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

  try {
    ws = new WebSocket(`wss://api.elevenlabs.io/v1/speech-to-text/realtime?${params}`, { headers: { 'xi-api-key': KEY } });
  } catch (e) { log('create_failed', { error: e.message }); onError?.(e.message); return { sendAudio() {}, close() {} }; }

  ws.on('open', () => { log('open', { lang: params.get('language_code'), model: MODEL }); while (queue.length && ws.readyState === 1) ws.send(queue.shift()); });
  ws.on('unexpected-response', (req, res) => {
    let body = '';
    res.on('data', (d) => { body += d; });
    res.on('end', () => { log('rejected', { status: res.statusCode, body: body.slice(0, 300) }); onError?.(`STT rejected ${res.statusCode}`); });
  });
  ws.on('message', (raw) => {
    let m; try { m = JSON.parse(raw.toString()); } catch { return; }
    if (m.message_type === 'partial_transcript') {
      if (m.text && m.text !== partial) { partial = m.text; partialAt = Date.now(); forced = false; onPartial?.(m.text); }
      if (!m.text) partial = '';
    }
    else if (m.message_type === 'committed_transcript') {
      partial = ''; forced = false;
      if (m.text?.trim()) { log('committed', { chars: m.text.length }); onFinal?.(m.text.trim()); }
    }
    else if (m.message_type && m.message_type !== 'partial_transcript' && m.message_type !== 'committed_transcript') {
      log('message', { type: m.message_type, detail: JSON.stringify(m).slice(0, 300) });
      if (/error|invalid/i.test(m.message_type)) onError?.(m.message_type);
    }
  });
  ws.on('error', (e) => { log('error', { error: e.message }); onError?.(e.message); });
  ws.on('close', (code, reason) => { clearInterval(timer); log('close', { code, reason: reason?.toString().slice(0, 200), chunks }); });

  return {
    sendAudio(buf) {
      if (closed) return;
      chunks++;
      const msg = JSON.stringify({ message_type: 'input_audio_chunk', audio_base_64: Buffer.from(buf).toString('base64'), commit: false, sample_rate: 16000 });
      try {
        if (ws.readyState === 1) ws.send(msg);
        else if (ws.readyState === 0 && queue.length < 50) queue.push(msg);
      } catch (e) { log('send_failed', { error: e.message }); }
    },
    close() { closed = true; clearInterval(timer); try { ws.close(); } catch {} },
  };
}
