export interface DoseComponent {
  value: number
  unit: string
}

export interface Substance {
  id: string
  name: string
  unit: string | null
  color: string
  created_at: string
  updated_at: string
}

export interface Log {
  id: string
  substance_id: string
  logged_at: string
  dose: number | null
  dose_unit: string | null
  doses: DoseComponent[] | null
  rating: number | null
  notes: string | null
  location: string | null
  created_at: string
  updated_at: string
}

export interface LogWithSubstance extends Log {
  substances: Substance
}

/** Marks a deleted record so the deletion survives merges between devices. */
export interface Tombstone {
  id: string
  kind: 'log' | 'substance'
  deleted_at: string
}

export interface DataFile {
  schemaVersion: 1
  substances: Substance[]
  logs: Log[]
  tombstones: Tombstone[]
}

export type DateRange = '7d' | '30d' | '3m' | '12m' | 'all'
export type Frequency = 'week' | 'month' | 'year'

export interface ChartDataPoint {
  date: string
  rawDate: string
  [substanceName: string]: number | string | null
}

export interface CsvRow {
  [column: string]: string
}

export interface ColumnMapping {
  date: string | null
  substance: string | null
  dose: string | null
  notes: string | null
}

export interface SubstanceMapping {
  [csvValue: string]: string | null
}

export interface LogInput {
  substance_id: string
  logged_at: string
  dose: number | null
  dose_unit: string | null
  doses: DoseComponent[] | null
  rating: number | null
  notes: string | null
  location: string | null
}

export type ImportRow = Omit<LogInput, 'rating' | 'location'>
