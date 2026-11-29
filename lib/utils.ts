import {
  format,
  parseISO,
  subDays,
  subMonths,
  startOfDay,
  parse,
  isValid,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  eachDayOfInterval,
  isSameMonth,
  isSameDay,
  addMonths,
  addWeeks,
  subWeeks,
} from 'date-fns'
import type { DateRange, Frequency, LogWithSubstance, ChartDataPoint, Substance } from './types'

export function getStartDate(range: DateRange): Date | null {
  const now = new Date()
  switch (range) {
    case '7d':
      return subDays(now, 7)
    case '30d':
      return subDays(now, 30)
    case '3m':
      return subMonths(now, 3)
    case '12m':
      return subMonths(now, 12)
    case 'all':
      return null
  }
}

export function formatAxisDate(dateStr: string, range: DateRange): string {
  const date = parseISO(dateStr)
  switch (range) {
    case '7d':
      return format(date, 'EEE d')
    case '30d':
      return format(date, 'd MMM')
    case '3m':
      return format(date, 'd MMM')
    case '12m':
      return format(date, 'MMM')
    case 'all':
      return format(date, "MMM ''yy")
  }
}

export function formatDose(dose: number | null, doseUnit: string | null): string {
  if (dose === null) return '—'
  const num = dose % 1 === 0 ? dose : dose.toFixed(1)
  return doseUnit ? `${num} ${doseUnit}` : `${num}`
}

// ── Dose note parser ──────────────────────────────────────────────────────────

export function parseNotesDose(notes: string): { dose: number | null; unit: string | null } {
  if (!notes?.trim()) return { dose: null, unit: null }

  const line = notes.trim().split('\n')[0].trim() // use first line

  // 1. Weight measurements: sum all occurrences of the same unit
  // e.g. "130mg + 60mg" → 190mg, "~0.6g with Lily" → 0.6g
  const weightRegex = /(\d+(?:\.\d+)?)\s*(mg|g|μg|ug|ml)/gi
  const weightMatches: Array<{ dose: number; unit: string }> = []
  let m: RegExpExecArray | null
  while ((m = weightRegex.exec(line)) !== null) {
    weightMatches.push({ dose: parseFloat(m[1]), unit: m[2].toLowerCase() })
  }
  if (weightMatches.length > 0) {
    const units = new Set(weightMatches.map((w) => w.unit))
    if (units.size === 1) {
      return { dose: weightMatches.reduce((s, w) => s + w.dose, 0), unit: [...units][0] }
    }
    return { dose: weightMatches[0].dose, unit: weightMatches[0].unit }
  }

  // 2. "Nx Description" — e.g. "1x Pink HelloKitty Pill", "4x Bombs"
  const countXMatch = line.match(/^(\d+(?:\.\d+)?)\s*[xX]\s*(.+)$/)
  if (countXMatch) {
    return { dose: parseFloat(countXMatch[1]), unit: countXMatch[2].trim() }
  }

  // 3. "N Description" (no x) — e.g. "2 Tabs", "3 Pints of Beer"
  const countSpaceMatch = line.match(/^(\d+(?:\.\d+)?)\s+([A-Za-z].+)$/)
  if (countSpaceMatch) {
    return { dose: parseFloat(countSpaceMatch[1]), unit: countSpaceMatch[2].trim() }
  }

  // 4. Bare text description — treat as dose: 1 with the text as the unit
  // e.g. "Tab", "Pink HelloKitty Pill", "Pint of Beer"
  if (/^[A-Za-z]/.test(line)) {
    return { dose: 1, unit: line }
  }

  return { dose: null, unit: null }
}

export function formatRating(rating: number | null): string {
  if (rating === null) return '—'
  return `${rating} / 10`
}

export function formatDateTime(dateStr: string): string {
  return format(parseISO(dateStr), 'd MMM yyyy, HH:mm')
}

export function formatDateShort(dateStr: string): string {
  return format(parseISO(dateStr), 'd MMM yyyy')
}

export function shouldGroupByMonth(range: DateRange): boolean {
  return range === '12m' || range === 'all'
}

export function getGroupKey(dateStr: string, range: DateRange): string {
  const date = parseISO(dateStr)
  return shouldGroupByMonth(range)
    ? format(date, 'yyyy-MM')
    : format(date, 'yyyy-MM-dd')
}

// Generate every date/month key in the visible range so gaps show as 0
function generateAllDateKeys(range: DateRange, logs: LogWithSubstance[]): string[] {
  const now = new Date()

  if (shouldGroupByMonth(range)) {
    let start: Date
    if (range === 'all') {
      if (logs.length === 0) return []
      const earliest = logs.reduce(
        (min, l) => (l.logged_at < min ? l.logged_at : min),
        logs[0].logged_at
      )
      const d = parseISO(earliest)
      start = new Date(d.getFullYear(), d.getMonth(), 1)
    } else {
      const s = getStartDate(range)!
      start = new Date(s.getFullYear(), s.getMonth(), 1)
    }
    const keys: string[] = []
    let current = start
    const endMonth = new Date(now.getFullYear(), now.getMonth(), 1)
    while (current <= endMonth) {
      keys.push(format(current, 'yyyy-MM'))
      current = addMonths(current, 1)
    }
    return keys
  } else {
    let start: Date
    if (range === 'all') {
      if (logs.length === 0) return []
      const earliest = logs.reduce(
        (min, l) => (l.logged_at < min ? l.logged_at : min),
        logs[0].logged_at
      )
      start = startOfDay(parseISO(earliest))
    } else {
      start = startOfDay(getStartDate(range)!)
    }
    return eachDayOfInterval({ start, end: now }).map((d) => format(d, 'yyyy-MM-dd'))
  }
}

// Binary chart: 1 if substance was used on that day/month, 0 if not
export function processLogsForChart(
  logs: LogWithSubstance[],
  substances: Substance[],
  activeSubstanceIds: Set<string>,
  range: DateRange
): ChartDataPoint[] {
  const activeSubstances = substances.filter((s) => activeSubstanceIds.has(s.id))
  if (activeSubstances.length === 0) return []

  // Build a set of date keys per substance where a log exists
  const usedDays: Record<string, Set<string>> = {}
  for (const substance of activeSubstances) {
    usedDays[substance.name] = new Set()
  }

  for (const log of logs) {
    if (!activeSubstanceIds.has(log.substance_id)) continue
    const key = getGroupKey(log.logged_at, range)
    const substanceName = log.substances.name
    if (usedDays[substanceName]) {
      usedDays[substanceName].add(key)
    }
  }

  const allKeys = generateAllDateKeys(range, logs)

  return allKeys.map((key) => {
    const displayDate = formatAxisDate(
      shouldGroupByMonth(range) ? `${key}-01` : key,
      range
    )
    const point: ChartDataPoint = { date: displayDate, rawDate: key }

    for (const substance of activeSubstances) {
      point[substance.name] = usedDays[substance.name].has(key) ? 1 : 0
    }

    return point
  })
}

export function computeStreak(logs: LogWithSubstance[]): number {
  if (logs.length === 0) return 0

  const logDays = new Set(
    logs.map((log) => format(parseISO(log.logged_at), 'yyyy-MM-dd'))
  )

  let streak = 0
  let current = startOfDay(new Date())

  while (logDays.has(format(current, 'yyyy-MM-dd'))) {
    streak++
    current = subDays(current, 1)
  }

  return streak
}

export function getMostActiveDay(logs: LogWithSubstance[]): string | null {
  if (logs.length === 0) return null

  const dayCounts: Record<string, number> = {}
  for (const log of logs) {
    const day = format(parseISO(log.logged_at), 'EEEE')
    dayCounts[day] = (dayCounts[day] || 0) + 1
  }

  return Object.entries(dayCounts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
}

export function averageOf(values: (number | null)[]): number | null {
  const nums = values.filter((v): v is number => v !== null)
  if (nums.length === 0) return null
  return nums.reduce((a, b) => a + b, 0) / nums.length
}

// CSV date parsing — handles YYYY-MM-DD, YYYYMMDD, DD/MM/YYYY, MM/DD/YYYY
export function parseCsvDate(raw: string): Date | null {
  const trimmed = raw.trim()

  const formats = [
    'yyyyMMdd',      // Streaks format: 20220828
    'yyyy-MM-dd',
    'dd/MM/yyyy',
    'MM/dd/yyyy',
    'yyyy/MM/dd',
    'd/M/yyyy',
    'M/d/yyyy',
  ]

  for (const fmt of formats) {
    const parsed = parse(trimmed, fmt, new Date())
    if (isValid(parsed)) return parsed
  }

  // Try native Date parsing as last resort
  const native = new Date(trimmed)
  if (isValid(native) && !isNaN(native.getTime())) return native

  return null
}

// Simple CSV parser that handles quoted fields
export function parseCSV(text: string): string[][] {
  const rows: string[][] = []
  let current = ''
  let inQuotes = false
  let row: string[] = []

  const normalised = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n')

  for (let i = 0; i < normalised.length; i++) {
    const ch = normalised[i]
    const next = normalised[i + 1]

    if (ch === '"') {
      if (inQuotes && next === '"') {
        current += '"'
        i++
      } else {
        inQuotes = !inQuotes
      }
    } else if (ch === ',' && !inQuotes) {
      row.push(current.trim())
      current = ''
    } else if (ch === '\n' && !inQuotes) {
      row.push(current.trim())
      if (row.some((cell) => cell !== '')) {
        rows.push(row)
      }
      row = []
      current = ''
    } else {
      current += ch
    }
  }

  if (current || row.length > 0) {
    row.push(current.trim())
    if (row.some((cell) => cell !== '')) {
      rows.push(row)
    }
  }

  return rows
}

// Calendar helpers
export function getCalendarDays(year: number, month: number): Date[] {
  const monthStart = startOfMonth(new Date(year, month - 1))
  const monthEnd = endOfMonth(monthStart)
  const calStart = startOfWeek(monthStart, { weekStartsOn: 1 }) // Monday
  const calEnd = endOfWeek(monthEnd, { weekStartsOn: 1 })
  return eachDayOfInterval({ start: calStart, end: calEnd })
}

export function isCurrentMonth(date: Date, year: number, month: number): boolean {
  return isSameMonth(date, new Date(year, month - 1))
}

export function isSameDayCheck(date1: Date, date2: Date): boolean {
  return isSameDay(date1, date2)
}

export function formatMonthYear(year: number, month: number): string {
  return format(new Date(year, month - 1), 'MMMM yyyy')
}

// ── Frequency chart helpers ────────────────────────────────────────────────

function getFrequencyKey(loggedAt: string, frequency: Frequency): string {
  const date = parseISO(loggedAt)
  switch (frequency) {
    case 'week':
      // Use ISO Monday of the week as the key
      return format(startOfWeek(date, { weekStartsOn: 1 }), 'yyyy-MM-dd')
    case 'month':
      return format(date, 'yyyy-MM')
    case 'year':
      return format(date, 'yyyy')
  }
}

function formatFrequencyLabel(key: string, frequency: Frequency): string {
  switch (frequency) {
    case 'week':
      return format(parseISO(key), 'd MMM')
    case 'month':
      return format(parseISO(`${key}-01`), "MMM ''yy")
    case 'year':
      return key
  }
}

function generateFrequencyKeys(frequency: Frequency, logs: LogWithSubstance[]): string[] {
  const now = new Date()

  if (logs.length === 0) {
    if (frequency === 'year') return [format(now, 'yyyy')]
    if (frequency === 'month') return [format(now, 'yyyy-MM')]
    return [format(startOfWeek(now, { weekStartsOn: 1 }), 'yyyy-MM-dd')]
  }

  const earliestStr = logs.reduce(
    (min, l) => (l.logged_at < min ? l.logged_at : min),
    logs[0].logged_at
  )
  const earliest = parseISO(earliestStr)

  switch (frequency) {
    case 'week': {
      const start = startOfWeek(earliest, { weekStartsOn: 1 })
      const keys: string[] = []
      let current = start
      while (current <= now) {
        keys.push(format(current, 'yyyy-MM-dd'))
        current = addWeeks(current, 1)
      }
      return keys
    }
    case 'month': {
      const start = startOfMonth(earliest)
      const keys: string[] = []
      let current = start
      while (current <= now) {
        keys.push(format(current, 'yyyy-MM'))
        current = addMonths(current, 1)
      }
      return keys
    }
    case 'year': {
      const startYear = earliest.getFullYear()
      const endYear = now.getFullYear()
      return Array.from({ length: endYear - startYear + 1 }, (_, i) => String(startYear + i))
    }
  }
}

// Returns count-per-period for each substance
export function processLogsForFrequencyChart(
  logs: LogWithSubstance[],
  substances: Substance[],
  activeSubstanceIds: Set<string>,
  frequency: Frequency
): ChartDataPoint[] {
  const activeSubstances = substances.filter((s) => activeSubstanceIds.has(s.id))
  if (activeSubstances.length === 0) return []

  // Count logs per substance per period key
  const activeLogs = logs.filter((log) => activeSubstanceIds.has(log.substance_id))

  const counts: Record<string, Record<string, number>> = {}
  for (const log of activeLogs) {
    const key = getFrequencyKey(log.logged_at, frequency)
    const name = log.substances.name
    if (!counts[key]) counts[key] = {}
    counts[key][name] = (counts[key][name] ?? 0) + 1
  }

  const allKeys = generateFrequencyKeys(frequency, activeLogs)

  return allKeys.map((key) => {
    const point: ChartDataPoint = {
      date: formatFrequencyLabel(key, frequency),
      rawDate: key,
    }
    for (const substance of activeSubstances) {
      point[substance.name] = counts[key]?.[substance.name] ?? 0
    }
    return point
  })
}
