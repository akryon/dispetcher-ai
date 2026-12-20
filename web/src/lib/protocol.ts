import type { Call, Card } from './types'
import { tr, pick, pickList } from './i18n'

// Ответ из списка признаков опасности: ищем по русскому тексту, показываем на языке интерфейса
const sig = (c: Card, re?: RegExp) => {
  const i = re ? (c.danger_signals ?? []).findIndex((d) => re.test(d)) : (c.danger_signals?.length ? 0 : -1)
  return i < 0 ? undefined : pickList(c, 'danger_signals')[i] ?? c.danger_signals![i]
}
const title = (c: Card) => pick(c, 'title')

// Протокол опроса: какие сведения по этому типу происшествия уже получены, а что ещё спросить.
// В реальных службах это карты вопросов (как в протоколах опроса 112); здесь они заполняются сами из карточки ИИ.
type Q = { q: string; got: (c: Card, call: Call) => string | false | undefined }
const addr: Q = { q: 'Точный адрес', got: (c, call) => call.speechLoc?.name || c.address_text }
const victims: Q = { q: 'Сколько пострадавших', got: (c) => c.victims?.count ? tr('{n} чел.', { n: c.victims.count }) : false }
const conscious: Q = { q: 'В сознании?', got: (c) => c.victims?.conscious && c.victims.conscious !== 'unknown' ? tr(c.victims.conscious === 'yes' ? 'да' : 'нет') : false }
const breathing: Q = { q: 'Дышит?', got: (c) => c.victims?.breathing && c.victims.breathing !== 'unknown' ? tr(c.victims.breathing === 'yes' ? 'да' : 'нет') : false }
const age: Q = { q: 'Возраст', got: (c) => c.victims?.age }
const weapon: Q = { q: 'Есть ли оружие', got: (c) => (c.weapons ? tr('да') : false) }
const danger: Q = { q: 'Опасность на месте', got: (c) => sig(c) }

const PROTOCOL: Record<string, Q[]> = {
  medical: [addr, conscious, breathing, age, victims],
  fire: [addr, { q: 'Остались ли люди внутри', got: (c) => sig(c, /внутри|люд|odam/i) }, { q: 'Что горит', got: (c) => /пожар|гор|yon/i.test(c.title + c.summary) ? title(c) : false }, victims, danger],
  traffic: [addr, victims, conscious, { q: 'Зажатые в машине', got: (c) => sig(c, /зажат|qisil/i) }, danger],
  violent: [addr, weapon, victims, { q: 'Нападавший рядом', got: (c) => sig(c, /рядом|нападав|скрыл/i) }, danger],
  domestic: [addr, weapon, victims, { q: 'Есть ли дети', got: (c) => sig(c, /дет|bola/i) }],
  gas: [addr, { q: 'Перекрыт ли газ', got: () => false }, victims, danger],
  cyber_fraud: [{ q: 'Сумма', got: (c) => c.cyber?.amount }, { q: 'Карта получателя', got: (c) => c.cyber?.cards?.[0] }, { q: 'Номер мошенника', got: (c) => c.cyber?.phones?.[0] }, { q: 'Банк и время перевода', got: () => false }],
  info: [{ q: 'Вопрос звонящего', got: (c) => title(c) }, { q: 'Экстренность исключена', got: (c) => (c.is_emergency ? false : tr('да, справка дана')) }, { q: 'Опасность на месте', got: (c) => (c.is_emergency ? false : tr('нет')) }],
  silent: [{ q: 'Есть ли голос или сигнал', got: () => false }, { q: 'Фоновые звуки', got: (c) => sig(c) || tr('проверены') }, { q: 'Перезвон на номер', got: () => false }],
  property: [addr, { q: 'Что похищено', got: (c) => c.summary ? title(c) : false }, { q: 'Когда это было', got: () => false }, danger],
}
const DEFAULT = [addr, { q: 'Что произошло', got: (c: Card) => (c.category !== 'other' ? title(c) : false) }, victims, danger]

export function aiSteps(call: Call) {
  const c = call.card
  const ai = call.transcript.filter((l) => l.role === 'ai' && !l.filler && !l.hold).length
  const out: { t: string; ok: boolean; warn?: boolean }[] = []
  if (call.transcript.some((l) => l.role === 'ai')) out.push({ t: ai > 1 ? tr('ИИ-линия ответила сразу, задала вопросов: {n}', { n: ai - 1 }) : tr('ИИ-линия ответила сразу'), ok: true })
  if (c) out.push({ t: c.engine === 'claude' ? tr('Карточка заполнена, точность {n}%', { n: Math.round(c.confidence * 100) }) : tr('Карточка заполнена по правилам'), ok: true })
  if (call.speechLoc) out.push({ t: tr('Адрес найден на карте: {a}', { a: call.speechLoc.name ?? '' }), ok: true })
  if (call.gps) out.push({ t: tr('Получен GPS телефона, точность ±{n} м', { n: call.gps.accuracy ?? '?' }), ok: true })
  if (call.locCheck) out.push({ t: tr(call.locCheck.status === 'match' ? 'Адрес из речи совпал с GPS' : 'Адрес из речи не совпадает с GPS'), ok: call.locCheck.status === 'match', warn: call.locCheck.status !== 'match' })
  if (call.duplicateOf) out.push({ t: tr('Найден похожий вызов: {id}', { id: call.duplicateOf.incidentId }), ok: true, warn: true })
  if (call.flags.includes('manip')) out.push({ t: tr('Попытка управлять ИИ заблокирована'), ok: true, warn: true })
  if (call.status === 'ringing') out.push({ t: tr('Передан оператору, звонящий на удержании'), ok: true })
  if (call.incidentId) out.push({ t: `→ ${call.incidentId}`, ok: true })
  return out
}

export function protocolFor(call: Call) {
  const c = call.card
  const list = c ? (PROTOCOL[c.category] ?? DEFAULT) : DEFAULT
  return list.map((x) => ({ key: x.q, q: tr(x.q), a: c ? x.got(c, call) : false }))
}
