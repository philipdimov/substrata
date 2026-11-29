import type { DataFile } from '@/lib/types'
import { joinLogs } from './schema'

export function toBackupJson(data: DataFile): string {
  return JSON.stringify(data, null, 2)
}

function csvCell(v: unknown): string {
  if (v === null || v === undefined) return ''
  const s = typeof v === 'string' ? v : typeof v === 'number' ? String(v) : JSON.stringify(v)
  return /[",\n\r]/.test(s) || /^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export const CSV_COLUMNS = [
  'id',
  'logged_at',
  'substance',
  'dose',
  'dose_unit',
  'doses',
  'rating',
  'notes',
  'location',
  'created_at',
  'updated_at',
] as const

/** One row per log. `doses` is a JSON array when a log has several dose components. */
export function toCsv(data: DataFile): string {
  const lines = [CSV_COLUMNS.join(',')]
  for (const l of joinLogs(data)) {
    lines.push(
      [l.id, l.logged_at, l.substances.name, l.dose, l.dose_unit, l.doses, l.rating, l.notes, l.location, l.created_at, l.updated_at]
        .map(csvCell)
        .join(',')
    )
  }
  return lines.join('\n') + '\n'
}

export function downloadText(filename: string, text: string, type: string): void {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
