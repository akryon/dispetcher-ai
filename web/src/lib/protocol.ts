import type { Call, Card } from './types'

// Протокол опроса: какие сведения по этому типу происшествия уже получены, а что ещё спросить.
// В реальных службах это карты вопросов (как в протоколах опроса 112); здесь они заполняются сами из карточки ИИ.
type Q = { q: string; got: (c: Card, call: Call) => string | false | undefined }
const addr: Q = { q: 'Точный адрес', got: (c, call) => call.speechLoc?.name || c.address_text }
const victims: Q = { q: 'Сколько пострадавших', got: (c) => c.victims?.count ? `${c.victims.count} чел.` : false }
const conscious: Q = { q: 'В сознании?', got: (c) => c.victims?.conscious && c.victims.conscious !== 'unknown' ? (c.victims.conscious === 'yes' ? 'да' : 'нет') : false }
const breathing: Q = { q: 'Дышит?', got: (c) => c.victims?.breathing && c.victims.breathing !== 'unknown' ? (c.victims.breathing === 'yes' ? 'да' : 'нет') : false }
const age: Q = { q: 'Возраст', got: (c) => c.victims?.age }
const weapon: Q = { q: 'Есть ли оружие', got: (c) => (c.weapons ? 'да' : false) }
const danger: Q = { q: 'Опасность на месте', got: (c) => c.danger_signals?.[0] }

const PROTOCOL: Record<string, Q[]> = {
  medical: [addr, conscious, breathing, age, victims],
  fire: [addr, { q: 'Остались ли люди внутри', got: (c) => c.danger_signals?.find((d) => /внутри|люд|odam/i.test(d)) }, { q: 'Что горит', got: (c) => /пожар|гор|yon/i.test(c.title + c.summary) ? c.title.replace(/^Пожар( в )?/i, '') || c.title : false }, victims, danger],
  traffic: [addr, victims, conscious, { q: 'Зажатые в машине', got: (c) => c.danger_signals?.find((d) => /зажат|qisil/i.test(d)) }, danger],
  violent: [addr, weapon, victims, { q: 'Нападавший рядом', got: (c) => c.danger_signals?.find((d) => /рядом|нападав|скрыл/i.test(d)) }, danger],
  domestic: [addr, weapon, victims, { q: 'Есть ли дети', got: (c) => c.danger_signals?.find((d) => /дет|bola/i.test(d)) }],
  gas: [addr, { q: 'Перекрыт ли газ', got: () => false }, victims, danger],
  cyber_fraud: [{ q: 'Сумма', got: (c) => c.cyber?.amount }, { q: 'Карта получателя', got: (c) => c.cyber?.cards?.[0] }, { q: 'Номер мошенника', got: (c) => c.cyber?.phones?.[0] }, { q: 'Банк и время перевода', got: () => false }],
  info: [{ q: 'Вопрос звонящего', got: (c) => c.title }, { q: 'Экстренность исключена', got: (c) => (c.is_emergency ? false : 'да, справка дана') }, { q: 'Опасность на месте', got: (c) => (c.is_emergency ? false : 'нет') }],
  silent: [{ q: 'Есть ли голос или сигнал', got: () => false }, { q: 'Фоновые звуки', got: (c) => c.danger_signals?.[0] || 'проверены' }, { q: 'Перезвон на номер', got: () => false }],
  property: [addr, { q: 'Что похищено', got: (c) => c.summary ? c.title : false }, { q: 'Когда это было', got: () => false }, danger],
}
const DEFAULT = [addr, { q: 'Что произошло', got: (c: Card) => (c.category !== 'other' ? c.title : false) }, victims, danger]

export function aiSteps(call: Call) {
  const c = call.card
  const ai = call.transcript.filter((l) => l.role === 'ai' && !l.filler && !l.hold).length
  const out: { t: string; ok: boolean; warn?: boolean }[] = []
  if (call.transcript.some((l) => l.role === 'ai')) out.push({ t: `ИИ-линия ответила сразу${ai > 1 ? `, задала вопросов: ${ai - 1}` : ''}`, ok: true })
  if (c) out.push({ t: `Карточка заполнена: ${c.engine === 'claude' ? 'Claude' : 'по правилам'}, уверенность ${Math.round(c.confidence * 100)}%`, ok: true })
  if (call.speechLoc) out.push({ t: `Адрес найден на карте: ${call.speechLoc.name}`, ok: true })
  if (call.gps) out.push({ t: `Получен GPS телефона, точность ±${call.gps.accuracy ?? '?'} м`, ok: true })
  if (call.locCheck) out.push({ t: call.locCheck.status === 'match' ? 'Адрес из речи совпал с GPS' : 'Адрес из речи не совпадает с GPS', ok: call.locCheck.status === 'match', warn: call.locCheck.status !== 'match' })
  if (call.duplicateOf) out.push({ t: `Найден похожий вызов: ${call.duplicateOf.incidentId}`, ok: true, warn: true })
  if (call.flags.includes('manip')) out.push({ t: 'Попытка управлять ИИ заблокирована', ok: true, warn: true })
  if (call.status === 'ringing') out.push({ t: 'Передан оператору, звонящий на удержании', ok: true })
  if (call.incidentId) out.push({ t: `Передано службам: ${call.incidentId}`, ok: true })
  return out
}

export function protocolFor(call: Call) {
  const c = call.card
  const list = c ? (PROTOCOL[c.category] ?? DEFAULT) : DEFAULT
  return list.map((x) => ({ q: x.q, a: c ? x.got(c, call) : false }))
}
