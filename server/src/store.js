import crypto from 'node:crypto';
import { extractCard, CATEGORIES } from './extract.js';
import { geocode, distanceM, districtOf } from './geo.js';
import { uzCyrToLat } from './translit.js';
import { findPlace, geocodeOnline } from './places.js';

const listeners = new Set();
export const state = { calls: [], incidents: [], audit: [], security: [], zones: [] };
let callSeq = 4500;
let incSeq = 1200;

export function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function emit() { const snap = snapshot(); for (const fn of listeners) fn(snap); }
export function snapshot() {
  return {
    calls: state.calls.slice(-60),
    incidents: state.incidents.slice(-100),
    audit: state.audit.slice(-80),
    security: state.security.slice(-30),
    zones: state.zones,
    settings,
    ts: Date.now(),
  };
}

// ---------- Журнал действий с хеш-цепочкой (нельзя незаметно изменить запись) ----------
export function audit(actor, action, details = {}, t = Date.now()) {
  const prev = state.audit.at(-1)?.hash ?? 'GENESIS';
  const entry = { i: state.audit.length, t, actor, action, details };
  entry.hash = crypto.createHash('sha256').update(prev + JSON.stringify(entry)).digest('hex');
  entry.prev = prev;
  state.audit.push(entry);
  return entry;
}
export function verifyAudit() {
  let prev = 'GENESIS';
  for (const e of state.audit) {
    const { hash, prev: p, ...rest } = e;
    const h = crypto.createHash('sha256').update(prev + JSON.stringify(rest)).digest('hex');
    if (h !== hash || p !== prev) return { ok: false, brokenAt: e.i };
    prev = hash;
  }
  return { ok: true, length: state.audit.length };
}

function security(level, title, details = '', uz = {}) {
  state.security.push({ id: crypto.randomUUID(), t: Date.now(), level, title, details, title_uz: uz.title, details_uz: uz.details });
}
export function securityEvent(level, title, details, uz) { security(level, title, details, uz); emit(); }

// ---------- Вызовы ----------
export function createCall({ source = 'demo', phone, lang = 'uz', gps = null, label }) {
  const call = {
    id: String(++callSeq),
    source, phone: phone || randomPhone(), lang, label,
    status: 'ringing', startedAt: Date.now(), answeredAt: null, endedAt: null,
    transcript: [], card: null, gps, speechLoc: null, locCheck: null,
    duplicateOf: null, incidentId: null, flags: [], operatorEdits: {},
  };
  // История номера: повторные звонки
  const prior = state.calls.filter((c) => c.phone === call.phone).length;
  if (prior) call.flags.push(`Этот номер звонил ещё ${prior} раз(а)`);
  // Зона происшествия: звонок с координатами внутри активной зоны сначала принимает ИИ
  const zone = gps && state.zones.find((z) => z.active && distanceM(gps, z.center) <= z.radius);
  if (zone) { call.zoneId = zone.id; call.flags.push(`Звонок из зоны: ${zone.title}`); }
  state.calls.push(call);
  audit('system', 'call.created', { id: call.id, source, phone: mask(call.phone) });
  // ИИ первой линии: когда операторы заняты или звонок из зоны происшествия
  if (zone || settings.aiFirstLine) {
    call.status = 'ai';
    call.aiTurns = 0;
    const ru = lang === 'ru';
    const greet = zone
      ? (ru ? `112, слушаю. Вы по поводу: ${ZONE_RU[zone.category] || 'происшествия'}?` : `Favqulodda xizmat, eshitaman. ${ZONE_UZ[zone.category] || 'Voqea'} haqidami?`)
      : (ru ? PHRASES.greet.ru : PHRASES.greet.uz);
    aiSay(call, greet);
  }
  emit();
  return call;
}

export const settings = { aiFirstLine: process.env.AI_FIRST_LINE !== 'false' };

// Короткие разговорные фразы. Озвучиваются заранее при запуске сервера, чтобы звучали мгновенно.
export const PHRASES = {
  greet: { uz: 'Favqulodda xizmat, eshitaman. Nima bo‘ldi?', ru: '112, слушаю. Что случилось?' },
  filler: { uz: ['Xo‘p, tushundim…', 'Ha, ha, eshityapman…', 'Xo‘p…'], ru: ['Так, понял…', 'Да-да, слушаю…', 'Хорошо…'] },
  where: { uz: 'Qayerdasiz? Manzilni ayting.', ru: 'Где вы находитесь? Назовите адрес.' },
  whereAgain: { uz: 'Unda aniq manzilni ayting, yaqinida nima bor?', ru: 'Тогда назовите точный адрес, что рядом?' },
  what: { uz: 'Qisqacha ayting, nima bo‘ldi?', ru: 'Коротко, что случилось?' },
  connect: { uz: 'Xo‘p, kuting, hozir ulayman.', ru: 'Хорошо, не кладите трубку, соединяю.' },
  connectNow: { uz: 'Tushundim, go‘shakni qo‘ymang, hozir ulayman.', ru: 'Понял, не кладите трубку, соединяю.' },
  hold: { uz: 'Operator ulanmoqda, go‘shakni qo‘ymang.', ru: 'Оператор подключается, не кладите трубку.' },
  robot: { uz: 'Men 112 ning avtomatik yordamchisiman. Hozir sizni operator bilan ulayman.', ru: 'Я автоматический помощник 112. Сейчас соединю вас с оператором.' },
  zoneMore: { uz: 'Xo‘p. Ichkarida odam qoldimi, jabrlanganlar bormi?', ru: 'Понял. Внутри остались люди, есть пострадавшие?' },
  zoneDone: { uz: 'Rahmat, ma’lumot yetkazildi, xizmatlar yo‘lda. Uzoqroq turing, mashinalarga yo‘l bering.', ru: 'Спасибо, информация передана, службы едут. Отойдите подальше и освободите дорогу машинам.' },
  info: { uz: 'Profilaktika inspektori mahalla tayanch punktida ish kunlari 9 dan 18 gacha qabul qiladi. Batafsil 1102 raqamida. Sog‘ bo‘ling!', ru: 'Профилактический инспектор принимает в опорном пункте махалли, по будням с 9 до 18. Подробнее по номеру 1102. Всего доброго!' },
};
const ZONE_UZ = { fire: 'Yong‘in', traffic: 'Avariya', gas: 'Gaz', violent: 'Hodisa', medical: 'Hodisa' };
const ZONE_RU = { fire: 'пожара', traffic: 'аварии', gas: 'газа', violent: 'происшествия', medical: 'происшествия' };
export function allPhrases() {
  const out = [];
  // фразы с «112» кэшируются в произносимом виде в index.js
  for (const v of Object.values(PHRASES)) for (const l of ['uz', 'ru']) out.push(...[].concat(v[l]));
  for (const l of Object.values(ZONE_UZ)) out.push(`Favqulodda xizmat, eshitaman. ${l} haqidami?`);
  return out;
}
export function setSettings(patch, by = 'supervisor') {
  Object.assign(settings, patch);
  audit(by, 'settings.changed', patch);
  emit();
}

const aiVoiceListeners = new Set();
const fillers = new Map();
export function onAiSay(fn) { aiVoiceListeners.add(fn); return () => aiVoiceListeners.delete(fn); }
// В демо оператор печатает реплику, а звонящий слышит её голосом (в реальной системе оператор говорит сам)
export function speakTo(id, text) { for (const fn of aiVoiceListeners) fn(id, text); }
function aiSay(c, text, opts = {}) {
  if (!opts.filler) clearTimeout(fillers.get(c.id));
  // Не повторяем ту же реплику, если она уже прозвучала только что
  const prev = c.transcript.filter((l) => l.role === 'ai').at(-1);
  if (prev && prev.text === text && Date.now() - prev.t < 4000) return;
  c.transcript.push({ role: 'ai', text, t: Date.now(), ...(opts.filler ? { filler: true } : {}) });
  for (const fn of aiVoiceListeners) fn(c.id, text);
  emit();
}

const DANGER = /(pichoq|qurol|\bqon\b|qon ket|qonayapti|nafas olmay|hushidan ket|ichkarida odam|odam qoldi|bola qoldi|yosh bola|нож|оружие|кровь|не дышит|без сознания|внутри человек|ребен|\boperator|\bоператор)/i;

// Логика ИИ первой линии. ИИ не отправляет службы сам: он собирает данные и передаёт человеку.
function aiFirstLineTurn(c) {
  if (c.status !== 'ai' || !c.card) return;
  const last = c.transcript.filter((l) => l.role === 'caller').at(-1)?.text || '';
  const L = c.lang === 'ru' ? 'ru' : 'uz';
  const P = (k) => PHRASES[k][L];
  const zone = c.zoneId && state.zones.find((z) => z.id === c.zoneId);
  c.aiTurns = (c.aiTurns || 0) + 1;

  const urgent = DANGER.test(last) || (c.card.priority === 1 && !zone) || /(gaz hidi|запах газа|yong‘in|yonyapti|пожар|горит)/i.test(last);
  const hasAddress = Boolean(c.card.address_text || c.card.place?.label || c.speechLoc);
  if (urgent && !zone) {
    // При угрозе жизни — один быстрый вопрос про адрес (без него службы не доедут), затем сразу к человеку
    if (!hasAddress && !c.urgentAsked && !/operator|оператор/i.test(last)) {
      c.urgentAsked = c.transcript.length;
      return aiSay(c, L === 'ru' ? 'Понял. Быстро назовите адрес!' : 'Tushundim. Tezda manzilni ayting!');
    }
    aiSay(c, P('connectNow'));
    return handOff(c, 'Сигнал опасности');
  }
  if (zone) {
    const inc = state.incidents.find((i) => i.id === zone.incidentId);
    if (/(boshqa|yo‘q|yoq|другой|другое|нет|не об этом)/i.test(last) && c.aiTurns === 1) {
      aiSay(c, P('connect'));
      return handOff(c, 'Другое происшествие в зоне');
    }
    if (inc && c.aiTurns > 1) inc.updates.push({ t: Date.now(), text: `Звонок №${c.id}: ${last}`, text_uz: `Qo‘ng‘iroq №${c.id}: ${last}` });
    if (c.aiTurns >= 2) {
      aiSay(c, P('zoneDone'));
      c.status = 'confirmed'; c.incidentId = zone.incidentId; c.endedAt = Date.now(); c.closedBy = 'ai';
      audit('ai-first-line', 'zone.call.handled', { id: c.id, incident: zone.incidentId });
      return emit();
    }
    return aiSay(c, P('zoneMore'));
  }
  const looksLikeQuestion = /(\?|qayerda|qachon|qanday|qancha|где|когда|как|сколько|куда)/i.test(last);
  if (c.card.category === 'info' && (c.card.confidence ?? 0) >= 0.75 && looksLikeQuestion) {
    aiSay(c, P('info'));
    c.status = 'closed'; c.endedAt = Date.now(); c.closedBy = 'ai';
    audit('ai-first-line', 'info.call.closed', { id: c.id });
    return emit();
  }
  // Диалог по недостающим данным: что случилось → где → переспрос адреса → передача человеку
  const clean = (a) => {
    if (!a) return '';
    let t = String(a).replace(/\([^)]*\)/g, '').replace(/\s+/g, ' ').replace(/[,\s]+$/, '').trim();
    if (L === 'uz') t = t.split(',').map((x) => x.trim()).filter((x) => x && !/[а-яё]/i.test(x)).join(', ');
    return t;
  };
  const where = clean(c.card.address_text) || clean(c.card.place?.label);
  if (c.aiPhase === 'confirm') {
    c.confirmTries = (c.confirmTries || 0) + 1;
    if (/^[\s,.!]*(ha|xa|ҳа|ха|hа|to‘g‘ri|tog'ri|to'g'ri|togri|shunday|albatta|xuddi|да|верно|правильно|точно|так)/i.test(last.trim()) || c.confirmTries >= 3) {
      aiSay(c, P('connect'));
      return handOff(c, 'Адрес подтверждён звонящим');
    }
    if (/(yo‘q|yoq\b|yo'q|noto‘g‘ri|aytmadim|aytganim|нет|не так|неправильно|не говорил)/i.test(last)) {
      c.aiPhase = 'collect'; c.addressRejected = true;
      return aiSay(c, P('whereAgain'));
    }
    // Человек ответил новой информацией: продолжаем с обновлённой карточкой
    c.aiPhase = 'collect';
    if (c.card.priority === 1 || c.card.category === 'gas' || c.card.category === 'fire') {
      aiSay(c, P('connectNow'));
      return handOff(c, 'Срочный случай');
    }
  }
  if ((c.card.category === 'other' || c.card.category === 'info') && c.aiTurns < 3 && !c.card.address_text) return aiSay(c, P('what'));
  if (!where || (c.addressRejected && !c.addressRetold)) {
    if (c.addressRejected && where) c.addressRetold = true;
    else if (c.aiTurns < 4) return aiSay(c, P('where'));
  }
  if (where) {
    c.aiPhase = 'confirm';
    return aiSay(c, L === 'ru' ? `${where}, правильно?` : `${where}, shundaymi?`);
  }
  aiSay(c, P('connect'));
  return handOff(c, 'Данные собраны');
}

function handOff(c, reason) {
  c.status = 'ringing';
  c.flags.push(`Передан ИИ: ${reason}`);
  audit('ai-first-line', 'call.handoff', { id: c.id, reason });
  emit();
  // Пока оператор не взял трубку, звонящий не должен слышать тишину
  let n = 0;
  const hold = setInterval(() => {
    if (c.status !== 'ringing' || ++n > 4) return clearInterval(hold);
    const ru = c.lang === 'ru';
    c.transcript.push({ role: 'ai', text: ru ? 'Оператор подключается, не кладите трубку.' : 'Operator ulanmoqda, go‘shakni qo‘ymang.', t: Date.now(), hold: true });
    for (const fn of aiVoiceListeners) fn(c.id, ru ? 'Оператор подключается, не кладите трубку.' : 'Operator ulanmoqda, go‘shakni qo‘ymang.');
    emit();
  }, 15000);
}

export function answerCall(id, by = 'operator') {
  const c = byId(id); if (!c) return;
  if (c.status === 'ringing' || c.status === 'ai') { c.status = 'active'; c.answeredAt ??= Date.now(); audit(by, 'call.answered', { id }); emit(); }
}

export function addLine(id, role, text) {
  const c = byId(id); if (!c || !text?.trim()) return;
  if (role === 'caller' && c.lang === 'uz') text = uzCyrToLat(text);
  c.transcript.push({ role, text: text.trim(), t: Date.now() });
  if (role === 'caller') c.partial = '';
  emit();
  if (role === 'caller') {
    if (c.status === 'ai') {
      const ru = c.lang === 'ru';
      if (/^[\s,.!?]*(allo+|alo+|алло+|ало+|алё|eshitasizmi|слышите|hello)[\s,.!?]*$/i.test(text)) {
        c.hellos = (c.hellos || 0) + 1;
        const lines = ru ? ['Да, слушаю вас, говорите.', 'Слышу вас. Что случилось?', 'Говорите, я на линии.'] : ['Ha, eshitaman, gapiring.', 'Eshityapman. Nima bo‘ldi?', 'Gapiravering, men liniyadaman.'];
        aiSay(c, lines[(c.hellos - 1) % lines.length]);
        return;
      }
      if (/(robotmisiz|robot misan|robotmi|sun’iy intellektmi|ты робот|вы робот|это робот|\bбот\b|\bии\?)/i.test(text)) {
        aiSay(c, ru ? PHRASES.robot.ru : PHRASES.robot.uz);
        return handOff(c, 'Звонящий спросил, робот ли это');
      }
      // Если ответ готовится дольше секунды, звучит короткое «Xo‘p, tushundim…», как у живого оператора
      const n = c.transcript.length;
      clearTimeout(fillers.get(c.id));
      if (text.trim().split(/\s+/).length >= 3)
      fillers.set(c.id, setTimeout(() => {
        if (c.status === 'ai' && c.transcript.length === n) {
          const list = ru ? PHRASES.filler.ru : PHRASES.filler.uz;
          aiSay(c, list[(c.aiTurns || 0) % list.length], { filler: true });
        }
      }, 1100));
    }
    scheduleExtract(c);
  }
}

const timers = new Map();
function scheduleExtract(c) {
  clearTimeout(timers.get(c.id));
  timers.set(c.id, setTimeout(() => runExtract(c), 350));
}

async function runExtract(c) {
  const callerCount = c.transcript.filter((l) => l.role === 'caller').length;
  const zone = c.zoneId && state.zones.find((z) => z.id === c.zoneId);
  const callerText = c.transcript.filter((l) => l.role === 'caller').map((l) => l.text).join(' ');
  // Справочник СОАТО: регион, район, махалля с исправлением ошибок распознавания
  const place = findPlace(callerText);
  const card = await extractCard(c.transcript, { zone: zone?.title, place: place?.label });
  c.card = { ...card, ...c.operatorEdits, place };
  // Геопривязка: сначала точные ориентиры Ташкента, затем OpenStreetMap по всей стране
  c.speechLoc = geocode(`${card.address_text || ''} ${callerText}`);
  if (place?.district && (!c.speechLoc || place.region !== 'Toshkent shahri')) {
    const q1 = [card.address_text, place.quarter && `${place.quarter} mahallasi`, place.district, place.region].filter(Boolean).join(', ');
    const hit = (await geocodeOnline(q1)) || (await geocodeOnline(`${place.district}, ${place.region}`));
    if (hit) c.speechLoc = { ...hit, name: place.label, district: place.district, source: 'osm' };
  }
  if (!card.address_text && place && !c.speechLoc) c.card.address_text = place.label;
  if (!card.address_text && c.speechLoc) {
    // Для переспроса используем слова самого звонящего, а не название из справочника
    const line = c.transcript.filter((l) => l.role === 'caller' && geocode(l.text)).at(-1);
    if (line) c.card.address_text = place?.label || line.text.replace(/[.!?]+$/, '');
  }
  if (c.gps && c.speechLoc) {
    const d = Math.round(distanceM(c.gps, c.speechLoc));
    c.locCheck = { distance: d, status: d < 1500 ? 'match' : 'mismatch' };
  } else c.locCheck = null;
  c.card.district = place?.district || districtOf(c.speechLoc || c.gps);
  if (card.manipulation_attempt && !c.flags.includes('manip')) {
    c.flags.push('manip');
    security('high', 'Попытка манипуляции ИИ голосом', `Вызов №${c.id}: звонящий пытался давать команды системе. Команда проигнорирована, решение за оператором.`,
      { title: 'Ovoz orqali SIni boshqarishga urinish', details: `Qo‘ng‘iroq №${c.id}: qo‘ng‘iroq qiluvchi tizimga buyruq berishga urindi. Buyruq e’tiborsiz qoldirildi, qarorni operator qabul qiladi.` });
    audit('ai-guard', 'prompt_injection.blocked', { id: c.id });
  }
  findDuplicate(c);
  emit();
  // Если пока шёл анализ, звонящий сказал ещё что-то — отвечаем уже на свежий анализ, а не на этот
  if (c.transcript.filter((l) => l.role === 'caller').length !== callerCount) return;
  aiFirstLineTurn(c);
}

function findDuplicate(c) {
  const loc = c.speechLoc || c.gps;
  if (!loc || !c.card || c.duplicateOf || c.incidentId) return;
  const group = (cat) => (['medical', 'traffic'].includes(cat) ? 'people' : cat);
  const same = (a, b) => a === 'other' || b === 'other' || group(a) === group(b);
  const match = state.incidents.find((i) =>
    i.status !== 'closed' && Date.now() - i.createdAt < 60 * 60 * 1000 &&
    distanceM(loc, i.location) < 800 && same(i.category, c.card.category));
  if (match) c.duplicateOf = { incidentId: match.id, title: match.title, distance: Math.round(distanceM(loc, match.location)) };
}

export function setGps(id, gps) {
  const c = byId(id); if (!c) return;
  c.gps = gps;
  const zone = state.zones.find((z) => z.active && distanceM(gps, z.center) <= z.radius);
  if (zone && !c.zoneId) { c.zoneId = zone.id; c.flags.push(`Звонок из зоны: ${zone.title}`); }
  if (c.speechLoc) { const d = Math.round(distanceM(c.gps, c.speechLoc)); c.locCheck = { distance: d, status: d < 1500 ? 'match' : 'mismatch' }; }
  emit();
}

let partialEmit = 0;
export function setPartial(id, text) {
  const c = byId(id); if (!c) return;
  c.partial = text;
  if (Date.now() - partialEmit > 200) { partialEmit = Date.now(); emit(); }
}

export function editCard(id, patch, by = 'operator') {
  const c = byId(id); if (!c) return;
  c.operatorEdits = { ...c.operatorEdits, ...patch };
  c.card = { ...(c.card || {}), ...patch };
  audit(by, 'card.edited', { id, fields: Object.keys(patch) });
  emit();
}

export function confirmCall(id, by = 'operator') {
  const c = byId(id); if (!c || !c.card) return;
  const loc = c.speechLoc || c.gps;
  if (c.duplicateOf) return mergeCall(id, c.duplicateOf.incidentId, by);
  const inc = {
    id: `I-${++incSeq}`, title: c.card.title, title_uz: c.card.title_uz, category: c.card.category, priority: c.card.priority,
    services: c.card.services, summary: c.card.summary, location: loc, address: c.speechLoc?.name || c.card.address_text || 'Уточняется',
    district: c.card.district, callIds: [c.id], status: 'dispatched', createdAt: Date.now(), updates: [], cyber: c.card.cyber,
  };
  state.incidents.push(inc);
  c.incidentId = inc.id; c.status = 'confirmed'; c.endedAt = Date.now();
  if (c.card.category === 'cyber_fraud' && c.card.cyber?.cards?.length) {
    security('medium', 'Запрос на блокировку карты сформирован', `Карты: ${c.card.cyber.cards.join(', ')} → платформа блокировки (Cardblock)`,
      { title: 'Kartani bloklash so‘rovi tuzildi', details: `Kartalar: ${c.card.cyber.cards.join(', ')} → bloklash platformasi (Cardblock)` });
  }
  audit(by, 'call.confirmed', { id, incident: inc.id, services: inc.services, priority: inc.priority });
  emit();
  return inc;
}

export function mergeCall(id, incidentId, by = 'operator') {
  const c = byId(id); const inc = state.incidents.find((i) => i.id === incidentId);
  if (!c || !inc) return;
  inc.callIds.push(c.id);
  inc.updates.push({ t: Date.now(), text: c.card?.summary || 'Дополнительный звонок', text_uz: c.card?.summary_uz || 'Qo‘shimcha qo‘ng‘iroq' });
  c.incidentId = inc.id; c.status = 'confirmed'; c.endedAt = Date.now();
  audit(by, 'call.merged', { id, incident: inc.id });
  emit();
}

export function endCall(id, by = 'operator') {
  const c = byId(id); if (!c) return;
  if (!['confirmed', 'closed'].includes(c.status)) c.status = 'closed';
  c.endedAt ??= Date.now();
  audit(by, 'call.closed', { id });
  emit();
}

// ---------- Зоны происшествий ----------
export function createZone({ incidentId, radius = 1000 }, by = 'supervisor') {
  const inc = state.incidents.find((i) => i.id === incidentId); if (!inc?.location) return;
  const zone = { id: `Z-${inc.id}`, incidentId, category: inc.category, title: inc.title + (inc.address ? `, ${inc.address}` : ''), title_uz: (inc.title_uz || inc.title) + (inc.address ? `, ${inc.address}` : ''), center: inc.location, radius, active: true, createdAt: Date.now() };
  state.zones = state.zones.filter((z) => z.id !== zone.id).concat(zone);
  audit(by, 'zone.created', { zone: zone.id, radius });
  emit();
  return zone;
}
export function closeZone(id, by = 'supervisor') {
  const z = state.zones.find((x) => x.id === id); if (!z) return;
  z.active = false; audit(by, 'zone.closed', { zone: id }); emit();
}

// ---------- Атака TDoS (демо) ----------
export function simulateTdos() {
  const n = 340;
  security('critical', 'Отражена TDoS-атака на линию 112', `${n} звонков за 2 минуты с диапазона +998 33 7xx-xx-xx, длительность 3–5 с, тишина. Поток отсечён до операторов, номера добавлены в стоп-лист.`,
    { title: '112 liniyasiga TDoS-hujum qaytarildi', details: `+998 33 7xx-xx-xx diapazonidan 2 daqiqada ${n} ta qo‘ng‘iroq, 3–5 soniya, jimlik. Oqim operatorlarga yetmasdan to‘xtatildi, raqamlar qora ro‘yxatga kiritildi.` });
  audit('tdos-guard', 'tdos.blocked', { calls: n });
  emit();
}

export const byId = (id) => state.calls.find((c) => c.id === String(id));
const mask = (p) => p.replace(/(\d{2})\d{3}(\d{2})$/, '$1***$2');
function randomPhone() {
  const ops = ['90', '91', '93', '94', '97', '99', '88', '33'];
  const d = () => Math.floor(Math.random() * 10);
  return `+998 ${ops[Math.floor(Math.random() * ops.length)]} ${d()}${d()}${d()}-${d()}${d()}-${d()}${d()}`;
}
export { CATEGORIES };
