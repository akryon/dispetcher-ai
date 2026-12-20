export type Role = 'caller' | 'operator' | 'ai'
export type Line = { role: Role; text: string; t: number }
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

export const CATEGORY: Record<string, { ru: string; color: string }> = {
  medical: { ru: 'Медпомощь', color: '#38bdf8' },
  fire: { ru: 'Пожар', color: '#f97316' },
  traffic: { ru: 'ДТП', color: '#eab308' },
  violent: { ru: 'Насилие', color: '#f43f5e' },
  property: { ru: 'Кража', color: '#a78bfa' },
  domestic: { ru: 'Семейный конфликт', color: '#e879f9' },
  cyber_fraud: { ru: 'Кибермошенничество', color: '#22d3ee' },
  gas: { ru: 'Газ', color: '#facc15' },
  info: { ru: 'Справка', color: '#94a3b8' },
  silent: { ru: 'Молчащий звонок', color: '#fb7185' },
  other: { ru: 'Другое', color: '#94a3b8' },
}

export const SERVICE: Record<number, { ru: string; cls: string }> = {
  101: { ru: '101 МЧС', cls: 'bg-orange-500/15 text-orange-300 ring-orange-400/30' },
  102: { ru: '102 Полиция', cls: 'bg-blue-500/15 text-blue-300 ring-blue-400/30' },
  103: { ru: '103 Скорая', cls: 'bg-emerald-500/15 text-emerald-300 ring-emerald-400/30' },
  104: { ru: '104 Газ', cls: 'bg-yellow-500/15 text-yellow-300 ring-yellow-400/30' },
}

export const PRIORITY: Record<number, { ru: string; cls: string }> = {
  1: { ru: 'Угроза жизни', cls: 'bg-rose-500 text-white' },
  2: { ru: 'Срочно', cls: 'bg-amber-400 text-amber-950' },
  3: { ru: 'Не срочно', cls: 'bg-slate-500 text-white' },
}
