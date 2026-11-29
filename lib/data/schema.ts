import type { DataFile, Log, LogWithSubstance, Substance, Tombstone } from '@/lib/types'

export const SCHEMA_VERSION = 1 as const

export function newId(): string {
  return crypto.randomUUID()
}

export function nowIso(): string {
  return new Date().toISOString()
}

const SEEDS: Array<Pick<Substance, 'name' | 'color'>> = [
  { name: 'Alcohol', color: '#f59e0b' },
  { name: 'Nicotine', color: '#ef4444' },
  { name: 'Caffeine', color: '#8b5cf6' },
]

export function createEmptyData(): DataFile {
  const now = nowIso()
  return {
    schemaVersion: SCHEMA_VERSION,
    substances: SEEDS.map((s) => ({ id: newId(), unit: null, created_at: now, updated_at: now, ...s })),
    logs: [],
    tombstones: [],
  }
}

export class InvalidDataError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'InvalidDataError'
  }
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const str = (v: unknown): string | null => (typeof v === 'string' ? v : null)
const num = (v: unknown): number | null => {
  if (typeof v === 'number' && Number.isFinite(v)) return v
  if (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))) return Number(v)
  return null
}

function parseSubstance(v: unknown): Substance {
  if (!isObj(v) || !str(v.id) || !str(v.name)) throw new InvalidDataError('Invalid substance record')
  const created = str(v.created_at) ?? str(v.updated_at) ?? nowIso()
  return {
    id: v.id as string,
    name: v.name as string,
    unit: str(v.unit),
    color: str(v.color) ?? '#94a3b8',
    created_at: created,
    updated_at: str(v.updated_at) ?? created,
  }
}

function parseLog(v: unknown): Log {
  if (!isObj(v) || !str(v.id) || !str(v.substance_id) || !str(v.logged_at)) {
    throw new InvalidDataError('Invalid log record')
  }
  const doses = Array.isArray(v.doses)
    ? v.doses
        .filter(isObj)
        .map((d) => ({ value: num(d.value), unit: str(d.unit) ?? '' }))
        .filter((d): d is { value: number; unit: string } => d.value !== null)
    : null
  const created = str(v.created_at) ?? str(v.logged_at)!
  const rating = num(v.rating)
  return {
    id: v.id as string,
    substance_id: v.substance_id as string,
    logged_at: v.logged_at as string,
    dose: num(v.dose),
    dose_unit: str(v.dose_unit),
    doses: doses && doses.length > 0 ? doses : null,
    rating: rating !== null && rating >= 1 && rating <= 10 ? Math.round(rating) : null,
    notes: str(v.notes),
    location: str(v.location),
    created_at: created,
    updated_at: str(v.updated_at) ?? created,
  }
}

function parseTombstone(v: unknown): Tombstone {
  if (!isObj(v) || !str(v.id) || (v.kind !== 'log' && v.kind !== 'substance') || !str(v.deleted_at)) {
    throw new InvalidDataError('Invalid deletion record')
  }
  return { id: v.id as string, kind: v.kind, deleted_at: v.deleted_at as string }
}

/** Validates a decrypted data file and upgrades older schema versions. Throws on anything unexpected. */
export function parseDataFile(raw: unknown): DataFile {
  if (!isObj(raw)) throw new InvalidDataError('Data file is not an object')
  const version = raw.schemaVersion
  if (typeof version !== 'number') throw new InvalidDataError('Data file has no schema version')
  if (version > SCHEMA_VERSION) {
    throw new InvalidDataError(
      `Data file uses schema version ${version}, but this app only understands up to ${SCHEMA_VERSION}. Update the app before continuing.`
    )
  }
  if (!Array.isArray(raw.substances) || !Array.isArray(raw.logs)) {
    throw new InvalidDataError('Data file is missing substances or logs')
  }
  return {
    schemaVersion: SCHEMA_VERSION,
    substances: raw.substances.map(parseSubstance),
    logs: raw.logs.map(parseLog),
    tombstones: Array.isArray(raw.tombstones) ? raw.tombstones.map(parseTombstone) : [],
  }
}

const UNKNOWN_SUBSTANCE: Substance = {
  id: '__unknown__',
  name: 'Unknown',
  unit: null,
  color: '#64748b',
  created_at: '1970-01-01T00:00:00.000Z',
  updated_at: '1970-01-01T00:00:00.000Z',
}

/** Logs joined with their substance, sorted oldest first. */
export function joinLogs(data: DataFile): LogWithSubstance[] {
  const byId = new Map(data.substances.map((s) => [s.id, s]))
  return data.logs
    .map((l) => ({ ...l, substances: byId.get(l.substance_id) ?? UNKNOWN_SUBSTANCE }))
    .sort((a, b) => (a.logged_at < b.logged_at ? -1 : a.logged_at > b.logged_at ? 1 : 0))
}

export function sortedSubstances(data: DataFile): Substance[] {
  return [...data.substances].sort((a, b) => a.name.localeCompare(b.name))
}
