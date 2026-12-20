const KEY = process.env.ELEVENLABS_API_KEY;
const VOICE = process.env.ELEVENLABS_VOICE_ID || 'hcmU8pg6NmFvkCVGGza8';
const MODELS = [process.env.ELEVENLABS_TTS_MODEL || 'eleven_v3', 'eleven_multilingual_v2'];
const cache = new Map();
export const ttsEnabled = () => Boolean(KEY);

// Синтез голоса ИИ-помощника. Возвращает mp3 в base64 или null.
export async function synthesize(text) {
  if (!KEY || !text) return null;
  if (cache.has(text)) return cache.get(text);
  for (const model of MODELS) {
    try {
      const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${VOICE}?output_format=mp3_44100_64`, {
        method: 'POST',
        headers: { 'xi-api-key': KEY, 'content-type': 'application/json', accept: 'audio/mpeg' },
        body: JSON.stringify({ text, model_id: model }),
      });
      if (!res.ok) { console.error('[tts]', model, res.status, (await res.text()).slice(0, 200)); continue; }
      const b64 = Buffer.from(await res.arrayBuffer()).toString('base64');
      if (cache.size > 200) cache.clear();
      cache.set(text, b64);
      return b64;
    } catch (e) { console.error('[tts]', model, e.message); }
  }
  return null;
}

// Синтез в сыром PCM 16 кГц (для самопроверки распознавания)
export async function synthesizePcm(text) {
  if (!KEY) return null;
  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${VOICE}?output_format=pcm_16000`, {
    method: 'POST', headers: { 'xi-api-key': KEY, 'content-type': 'application/json' },
    body: JSON.stringify({ text, model_id: MODELS[0] }),
  });
  return res.ok ? Buffer.from(await res.arrayBuffer()) : null;
}
