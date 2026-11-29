import type { ColumnMapping, DoseComponent, ImportRow, Substance, SubstanceMapping } from './types'
import { parseCsvDate, parseNotesDose } from './utils'

/** True if headers match the Streaks app CSV export. */
export function isStreaksFormat(headers: string[]): boolean {
  return ['task_id', 'entry_type', 'entry_date', 'title'].every((h) => headers.includes(h))
}

/** For Streaks exports keep only completed entries; returns the rows and how many "missed" were dropped. */
export function filterStreaksRows(headers: string[], rows: string[][]): { rows: string[][]; missed: number } {
  if (!isStreaksFormat(headers)) return { rows, missed: 0 }
  const typeIdx = headers.indexOf('entry_type')
  return {
    rows: rows.filter((r) => r[typeIdx] === 'completed_manually'),
    missed: rows.filter((r) => r[typeIdx] === 'missed_manually').length,
  }
}

export function hasDoseColumns(headers: string[]): boolean {
  return headers.some((h) => /^dose_\d+_value$/.test(h))
}

/**
 * Parses dose_N_value / dose_N_unit columns. Sums doses sharing one unit, else takes the
 * first. `doses` is only set when there is more than one component.
 */
export function parseDoseFromColumns(
  row: string[],
  headers: string[]
): { dose: number | null; unit: string | null; doses: DoseComponent[] | null } {
  const pairs: DoseComponent[] = []
  for (let n = 1; headers.includes(`dose_${n}_value`); n++) {
    const val = row[headers.indexOf(`dose_${n}_value`)]?.trim()
    const unit = row[headers.indexOf(`dose_${n}_unit`)]?.trim()
    if (val && unit) {
      const num = parseFloat(val)
      if (!isNaN(num) && num > 0) pairs.push({ value: num, unit })
    }
  }
  if (pairs.length === 0) return { dose: null, unit: null, doses: null }
  if (pairs.length === 1) return { dose: pairs[0].value, unit: pairs[0].unit, doses: null }
  const sameUnit = new Set(pairs.map((p) => p.unit)).size === 1
  const dose = sameUnit ? pairs.reduce((s, p) => s + p.value, 0) : pairs[0].value
  return { dose, unit: pairs[0].unit, doses: pairs }
}

export function autoDetectColumnMapping(headers: string[]): ColumnMapping {
  if (isStreaksFormat(headers)) {
    return {
      date: 'entry_date',
      substance: 'title',
      dose: headers.includes('quantity') ? 'quantity' : null,
      notes: headers.includes('notes') ? 'notes' : null,
    }
  }
  const lower = headers.map((h) => h.toLowerCase())
  const find = (keywords: string[]): string | null => {
    for (const kw of keywords) {
      const i = lower.findIndex((h) => h.includes(kw))
      if (i !== -1) return headers[i]
    }
    return null
  }
  return {
    date: find(['date', 'time', 'day']),
    substance: find(['substance', 'habit', 'item', 'name', 'type', 'title']),
    dose: find(['dose', 'count', 'amount', 'quantity', 'value']),
    notes: find(['note', 'comment', 'description', 'remark']),
  }
}

/** Case/space/hyphen-insensitive match of a CSV value to a substance ID. */
export function findAutoMatch(csvValue: string, substances: Substance[]): string | null {
  const normalize = (s: string) => s.toLowerCase().replace(/[-\s]/g, '')
  const normCsv = normalize(csvValue)
  if (!normCsv) return null
  const exact = substances.find((s) => normalize(s.name) === normCsv)
  if (exact) return exact.id
  for (const s of substances) {
    const n = normalize(s.name)
    if (normCsv.includes(n) || n.includes(normCsv)) return s.id
  }
  return null
}

/** Parsed dose for one row, as shown in the preview and stored on import. */
export function parseRowDose(
  row: string[],
  headers: string[],
  mapping: ColumnMapping
): { dose: number | null; unit: string | null; doses: DoseComponent[] | null } {
  if (hasDoseColumns(headers)) return parseDoseFromColumns(row, headers)
  const doseIdx = mapping.dose ? headers.indexOf(mapping.dose) : -1
  const notesIdx = mapping.notes ? headers.indexOf(mapping.notes) : -1
  const rawDose = doseIdx !== -1 ? row[doseIdx] : undefined
  const parsedCol = rawDose && rawDose.trim() !== '' ? parseFloat(rawDose) : null
  if (parsedCol !== null && !isNaN(parsedCol) && parsedCol > 0) return { dose: parsedCol, unit: null, doses: null }
  const rawNotes = notesIdx !== -1 ? row[notesIdx]?.trim() : ''
  if (rawNotes) {
    const p = parseNotesDose(rawNotes)
    return { dose: p.dose, unit: p.unit, doses: null }
  }
  return { dose: null, unit: null, doses: null }
}

/** Turns mapped CSV rows into log rows. Rows with no date, unparseable date or unmapped substance are left out. */
export function buildImportRows(
  headers: string[],
  rows: string[][],
  mapping: ColumnMapping,
  substanceMapping: SubstanceMapping
): { rows: ImportRow[]; unusable: number } {
  if (!mapping.date || !mapping.substance) return { rows: [], unusable: rows.length }
  const dateIdx = headers.indexOf(mapping.date)
  const subIdx = headers.indexOf(mapping.substance)
  const notesIdx = mapping.notes ? headers.indexOf(mapping.notes) : -1

  const out: ImportRow[] = []
  let unusable = 0
  for (const row of rows) {
    const rawDate = row[dateIdx]
    const rawSub = row[subIdx]
    const date = rawDate ? parseCsvDate(rawDate) : null
    const substanceId = rawSub ? substanceMapping[rawSub] : null
    if (!date || !substanceId) {
      unusable++
      continue
    }
    const notes = (notesIdx !== -1 ? row[notesIdx]?.trim() : '') || null
    const { dose, unit, doses } = parseRowDose(row, headers, mapping)
    out.push({
      substance_id: substanceId,
      // Date-only CSVs are stored at local noon, as before.
      logged_at: new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12, 0, 0).toISOString(),
      dose,
      dose_unit: unit,
      doses,
      notes,
    })
  }
  return { rows: out, unusable }
}
