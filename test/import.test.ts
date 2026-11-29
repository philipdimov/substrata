import { describe, expect, it } from 'vitest'
import { parseCSV, parseCsvDate } from '@/lib/utils'
import {
  autoDetectColumnMapping,
  buildImportRows,
  filterStreaksRows,
  findAutoMatch,
  isStreaksFormat,
  parseDoseFromColumns,
} from '@/lib/import'
import { importRows } from '@/lib/data/ops'
import { data, sub } from './helpers'

// Synthetic fixture in the Streaks export shape (no real data).
const STREAKS = [
  '﻿task_id,title,icon,entry_type,entry_date,entry_timestamp,entry_timezone,quantity,page,notes,dose_1_value,dose_1_unit,dose_2_value,dose_2_unit',
  't1,Coffee,i,completed_manually,20240105,x,UTC,,1,"Flat white, oat",120,mg,60,mg',
  't1,Coffee,i,missed_manually,20240106,x,UTC,,1,,,,,',
  't2,Beer,i,completed_manually,20240107,x,UTC,,1,,2,pint,,',
  't3,Unknown Thing,i,completed_manually,20240108,x,UTC,,1,,,,,',
  't2,Beer,i,completed_manually,notadate,x,UTC,,1,,,,,',
].join('\r\n')

describe('CSV parsing', () => {
  it('handles BOM, CRLF, quoted commas and escaped quotes', () => {
    const rows = parseCSV('﻿a,b\r\n"x, y","say ""hi"""\r\n\r\n')
    expect(rows).toEqual([['a', 'b'], ['x, y', 'say "hi"']])
  })

  it.each([
    ['20220828', [2022, 7, 28]],
    ['2022-08-28', [2022, 7, 28]],
    ['28/08/2022', [2022, 7, 28]],
    ['2022/08/28', [2022, 7, 28]],
    ['8/28/2022', [2022, 7, 28]],
  ])('parses date %s', (raw, [y, m, d]) => {
    const date = parseCsvDate(raw)!
    expect([date.getFullYear(), date.getMonth(), date.getDate()]).toEqual([y, m, d])
  })

  it('rejects junk dates', () => {
    expect(parseCsvDate('notadate')).toBeNull()
  })
})

describe('Streaks import', () => {
  const [headers, ...rows] = parseCSV(STREAKS)
  const substances = [sub('caf', 'Coffee'), sub('alc', 'Beer')]

  it('detects the format and maps columns', () => {
    expect(isStreaksFormat(headers)).toBe(true)
    expect(autoDetectColumnMapping(headers)).toEqual({ date: 'entry_date', substance: 'title', dose: 'quantity', notes: 'notes' })
  })

  it('keeps completed entries only', () => {
    const r = filterStreaksRows(headers, rows)
    expect(r.rows).toHaveLength(4)
    expect(r.missed).toBe(1)
  })

  it('sums multi-dose columns of the same unit', () => {
    expect(parseDoseFromColumns(rows[0], headers)).toEqual({
      dose: 180, unit: 'mg', doses: [{ value: 120, unit: 'mg' }, { value: 60, unit: 'mg' }],
    })
  })

  it('builds rows, skipping unmapped substances and bad dates', () => {
    const mapping = autoDetectColumnMapping(headers)
    const { rows: completed } = filterStreaksRows(headers, rows)
    const subMap = Object.fromEntries(['Coffee', 'Beer', 'Unknown Thing'].map((v) => [v, findAutoMatch(v, substances)]))
    expect(subMap['Unknown Thing']).toBeNull()
    const built = buildImportRows(headers, completed, mapping, subMap)
    expect(built.rows).toHaveLength(2)
    expect(built.unusable).toBe(2)
    expect(built.rows[0]).toMatchObject({ substance_id: 'caf', dose: 180, dose_unit: 'mg', notes: 'Flat white, oat' })
    expect(new Date(built.rows[0].logged_at).getHours()).toBe(12)
    expect(built.rows[1]).toMatchObject({ substance_id: 'alc', dose: 2, dose_unit: 'pint', doses: null })
  })

  it('skips duplicates of existing entries on re-import', () => {
    const mapping = autoDetectColumnMapping(headers)
    const { rows: completed } = filterStreaksRows(headers, rows)
    const subMap = { Coffee: 'caf', Beer: 'alc' }
    const built = buildImportRows(headers, completed, mapping, subMap).rows
    const first = importRows(data([], [], substances), built)
    expect(first).toMatchObject({ imported: 2, skipped: 0 })
    const second = importRows(first.data, built)
    expect(second).toMatchObject({ imported: 0, skipped: 2 })
    expect(second.data.logs).toHaveLength(2)
  })
})

describe('generic CSV import', () => {
  it('auto-maps common headers and parses doses from notes', () => {
    const [headers, ...rows] = parseCSV('Date,Substance,Notes\n2024-03-01,caffeine,130mg + 60mg\n01/03/2024,Alcohol,3 Pints of Beer')
    const mapping = autoDetectColumnMapping(headers)
    expect(mapping).toEqual({ date: 'Date', substance: 'Substance', dose: null, notes: 'Notes' })
    const subs = [sub('c', 'Caffeine'), sub('a', 'Alcohol')]
    const built = buildImportRows(headers, rows, mapping, { caffeine: findAutoMatch('caffeine', subs), Alcohol: findAutoMatch('Alcohol', subs) }).rows
    expect(built.map((r) => [r.substance_id, r.dose, r.dose_unit])).toEqual([
      ['c', 190, 'mg'],
      ['a', 3, 'Pints of Beer'],
    ])
  })

  it('prefers an exact substance name over a partial match', () => {
    const subs = [sub('1', 'MDMA'), sub('2', 'MD')]
    expect(findAutoMatch('md', subs)).toBe('2')
  })
})
