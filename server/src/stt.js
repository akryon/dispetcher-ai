import WebSocket from 'ws';

const KEY = process.env.ELEVENLABS_API_KEY;
const MODEL = process.env.ELEVENLABS_STT_MODEL || 'scribe_v3_live';
export const sttEnabled = () => Boolean(KEY);

// Потоковое распознавание речи: браузер шлёт PCM 16 кГц моно, сервер пересылает в ElevenLabs.
// Ключ API никогда не уходит в браузер.
export function createSttSession({ lang = 'uz', onFinal, onPartial, onError }) {
  const params = new URLSearchParams({
    model_id: MODEL,
    audio_format: 'pcm_16000',
    commit_strategy: 'vad',
    // Язык задаётся жёстко: при автоопределении узбекская речь иногда распознаётся как русская
    language_code: lang === 'ru' ? 'rus' : 'uzb',
  });
  const ws = new WebSocket(`wss://api.elevenlabs.io/v1/speech-to-text/realtime?${params}`, { headers: { 'xi-api-key': KEY } });
  const queue = [];
  let open = false;

  ws.on('open', () => { open = true; while (queue.length) ws.send(queue.shift()); });
  ws.on('message', (raw) => {
    let m; try { m = JSON.parse(raw.toString()); } catch { return; }
    if (m.message_type === 'partial_transcript' && m.text) onPartial?.(m.text);
    else if (m.message_type === 'committed_transcript' && m.text?.trim()) onFinal?.(m.text.trim());
    else if (m.message_type === 'invalid_request' || m.message_type === 'input_error' || m.error) onError?.(m.error || m.message || m.message_type);
  });
  ws.on('error', (e) => onError?.(e.message));

  return {
    sendAudio(buf) {
      const msg = JSON.stringify({ message_type: 'input_audio_chunk', audio_base_64: Buffer.from(buf).toString('base64'), commit: false, sample_rate: 16000 });
      if (open) ws.send(msg); else if (queue.length < 50) queue.push(msg);
    },
    close() { try { ws.close(); } catch {} },
  };
}
