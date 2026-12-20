import { tr } from './i18n'

export type Role = 'caller' | 'operator' | 'ai'
export type Line = { role: Role; text: string; t: number; filler?: boolean; hold?: boolean }
export type Point = { lat: number; lng: number; accuracy?: number; name?: string; district?: string; source?: string }

export type Card = {
  category: string
  title: string
  summary: string
  address_text?: string
  victims?: { count?: number; conscious?: string; breathing?: string; age?: string }
  weapons?: boolean
  danger_signals?: string[]
  priority: 1 | 2 | 3
  services: number[]
  is_emergency: boolean
  next_question_ru: string
  next_question_caller_lang?: string
  cyber?: { cards?: string[]; phones?: string[]; accounts?: string[]; amount?: string }
  manipulation_attempt?: boolean
  caller_language: string
  confidence: number
  engine?: string
  district?: string | null
}

export type Call = {
  id: string
  source: string
  phone: string
  lang: string
  label?: string
  status: 'ringing' | 'ai' | 'active' | 'confirmed' | 'closed'
  startedAt: number
  answeredAt: number | null
  endedAt: number | null
  transcript: Line[]
  card: Card | null
  gps: Point | null
  speechLoc: Point | null
  locCheck: { distance: number; status: 'match' | 'mismatch' } | null
  duplicateOf: { incidentId: string; title: string; distance: number } | null
  incidentId: string | null
  zoneId?: string
  flags: string[]
  partial?: string
  closedBy?: string
}

export type Incident = {
  id: string
  title: string
  category: string
  priority: number
  services: number[]
  summary: string
  location: Point | null
  address: string
  district?: string | null
  callIds: string[]
  status: string
  createdAt: number
  updates: { t: number; text: string }[]
}

export type AuditEntry = { i: number; t: number; actor: string; action: string; details: Record<string, unknown>; hash: string; prev: string }
export type SecurityEvent = { id: string; t: number; level: 'critical' | 'high' | 'medium'; title: string; details: string }
export type Zone = { id: string; incidentId: string; title: string; center: Point; radius: number; active: boolean; createdAt: number }

export type Snapshot = {
  calls: Call[]
  incidents: Incident[]
  audit: AuditEntry[]
  security: SecurityEvent[]
  zones: Zone[]
  settings: { aiFirstLine: boolean }
  ts: number
}

export const catName = (k: string) => tr(CATEGORY[k]?.ru ?? 'Другое')
export const svcName = (s: number) => tr(SERVICE[s]?.ru ?? '')

export const CATEGORY: Record<string, { ru: string; color: string }> = {
  medical: { ru: 'Медпомощь', color: '#5fb3d9' },
  fire: { ru: 'Пожар', color: '#e8743b' },
  traffic: { ru: 'ДТП', color: '#d9b440' },
  violent: { ru: 'Насилие', color: '#f0525a' },
  property: { ru: 'Кража', color: '#9d8fd9' },
  domestic: { ru: 'Семейный конфликт', color: '#d08ac0' },
  cyber_fraud: { ru: 'Кибермошенничество', color: '#3fd0bd' },
  gas: { ru: 'Утечка газа', color: '#c9c25a' },
  info: { ru: 'Справка', color: '#8c95a1' },
  silent: { ru: 'Молчащий звонок', color: '#c77d8a' },
  other: { ru: 'Другое', color: '#8c95a1' },
}

// Службы: цвет только у номера, чтобы не было «радуги»
export const SERVICE: Record<number, { ru: string; short: string }> = {
  101: { ru: 'МЧС', short: '101' },
  102: { ru: 'Полиция', short: '102' },
  103: { ru: 'Скорая', short: '103' },
  104: { ru: 'Газ', short: '104' },
}

export const PRIORITY: Record<number, { ru: string; color: string; text: string }> = {
  1: { ru: 'Угроза жизни', color: 'var(--color-p1)', text: 'text-p1' },
  2: { ru: 'Срочно', color: 'var(--color-p2)', text: 'text-p2' },
  3: { ru: 'Не срочно', color: 'var(--color-p3)', text: 'text-p3' },
}
