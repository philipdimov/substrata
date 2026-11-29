import type { DataFile, ImportRow, Log, LogInput, Substance } from '@/lib/types'
import { newId, nowIso } from './schema'

export function addLog(data: DataFile, input: LogInput): { data: DataFile; log: Log } {
  const now = nowIso()
  const log: Log = { id: newId(), ...input, created_at: now, updated_at: now }
  return { data: { ...data, logs: [...data.logs, log] }, log }
}

export function updateLog(data: DataFile, id: string, input: Partial<LogInput>): DataFile {
  const now = nowIso()
  return {
    ...data,
    logs: data.logs.map((l) => (l.id === id ? { ...l, ...input, id, updated_at: now } : l)),
  }
}

export function deleteLogs(data: DataFile, ids: string[]): DataFile {
  const now = nowIso()
  const set = new Set(ids)
  return {
    ...data,
    logs: data.logs.filter((l) => !set.has(l.id)),
    tombstones: [
      ...data.tombstones.filter((t) => !(t.kind === 'log' && set.has(t.id))),
      ...ids.map((id) => ({ id, kind: 'log' as const, deleted_at: now })),
    ],
  }
}

export class DuplicateSubstanceError extends Error {
  constructor(name: string) {
    super(`"${name}" already exists`)
    this.name = 'DuplicateSubstanceError'
  }
}

export function addSubstance(data: DataFile, input: { name: string; color: string }): { data: DataFile; substance: Substance } {
  const name = input.name.trim()
  if (!name) throw new Error('Name is required')
  if (data.substances.some((s) => s.name.toLowerCase() === name.toLowerCase())) {
    throw new DuplicateSubstanceError(name)
  }
  const now = nowIso()
  const substance: Substance = { id: newId(), name, unit: null, color: input.color, created_at: now, updated_at: now }
  return { data: { ...data, substances: [...data.substances, substance] }, substance }
}

export function updateSubstance(data: DataFile, id: string, input: { name?: string; color?: string }): DataFile {
  const name = input.name?.trim()
  if (name !== undefined) {
    if (!name) throw new Error('Name is required')
    if (data.substances.some((s) => s.id !== id && s.name.toLowerCase() === name.toLowerCase())) {
      throw new DuplicateSubstanceError(name)
    }
  }
  const now = nowIso()
  return {
    ...data,
    substances: data.substances.map((s) =>
      s.id === id ? { ...s, ...(name ? { name } : {}), ...(input.color ? { color: input.color } : {}), updated_at: now } : s
    ),
  }
}

/** Key used to detect duplicates on import: same instant + same substance. */
export function duplicateKey(loggedAt: string, substanceId: string): string {
  return `${new Date(loggedAt).toISOString()}|${substanceId}`
}

/**
 * Adds imported rows, skipping any whose date+substance already exists in the data.
 * Rows repeated within the same file are all kept (a CSV can genuinely have two entries
 * for one substance on one day), matching the previous app's behaviour.
 */
export function importRows(data: DataFile, rows: ImportRow[]): { data: DataFile; imported: number; skipped: number } {
  const existing = new Set(data.logs.map((l) => duplicateKey(l.logged_at, l.substance_id)))
  const now = nowIso()
  const added: Log[] = []
  for (const row of rows) {
    if (existing.has(duplicateKey(row.logged_at, row.substance_id))) continue
    added.push({ id: newId(), ...row, rating: null, location: null, created_at: now, updated_at: now })
  }
  return { data: { ...data, logs: [...data.logs, ...added] }, imported: added.length, skipped: rows.length - added.length }
}

/**
 * Marks every record in a backup as edited now — and strictly after any deletion in
 * `current` — so restoring it brings back entries deleted since the backup was made.
 */
export function reviveBackup(backup: DataFile, current?: DataFile): DataFile {
  const latestDeletion = (current?.tombstones ?? []).reduce((m, t) => Math.max(m, Date.parse(t.deleted_at) || 0), 0)
  const now = new Date(Math.max(Date.now(), latestDeletion + 1)).toISOString()
  return {
    ...backup,
    logs: backup.logs.map((l) => ({ ...l, updated_at: now })),
    substances: backup.substances.map((s) => ({ ...s, updated_at: now })),
    tombstones: [],
  }
}

export function distinctDoseUnits(data: DataFile): string[] {
  const units = new Set<string>()
  for (const l of data.logs) {
    if (l.dose_unit) units.add(l.dose_unit)
    for (const d of l.doses ?? []) if (d.unit) units.add(d.unit)
  }
  return Array.from(units).sort()
}
