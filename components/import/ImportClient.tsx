'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import type { ColumnMapping, SubstanceMapping } from '@/lib/types'
import { useStore } from '@/lib/store'
import {
  autoDetectColumnMapping,
  buildImportRows,
  filterStreaksRows,
  findAutoMatch,
  isStreaksFormat,
  parseRowDose,
} from '@/lib/import'
import CsvDropzone from './CsvDropzone'
import ColumnMapper from './ColumnMapper'
import SubstanceMapper from './SubstanceMapper'
import Card from '@/components/ui/Card'

type Stage = 'upload' | 'map' | 'done'

const PALETTE = ['#ec4899', '#22c55e', '#06b6d4', '#a78bfa', '#f97316', '#f43f5e', '#3b82f6', '#84cc16', '#14b8a6', '#fbbf24']

export default function ImportClient() {
  const { substances, importRows, addSubstance } = useStore()
  const [stage, setStage] = useState<Stage>('upload')
  const [headers, setHeaders] = useState<string[]>([])
  const [filteredRows, setFilteredRows] = useState<string[][]>([])
  const [streaksDetected, setStreaksDetected] = useState(false)
  const [missedCount, setMissedCount] = useState(0)
  const [columnMapping, setColumnMapping] = useState<ColumnMapping>({ date: null, substance: null, dose: null, notes: null })
  const [substanceMapping, setSubstanceMapping] = useState<SubstanceMapping>({})
  const [result, setResult] = useState<{ imported: number; skipped: number; unusable: number } | null>(null)
  const [importError, setImportError] = useState<string | null>(null)

  function handleParsed(parsedHeaders: string[], parsedRows: string[][]) {
    setHeaders(parsedHeaders)
    setStreaksDetected(isStreaksFormat(parsedHeaders))
    const { rows, missed } = filterStreaksRows(parsedHeaders, parsedRows)
    setFilteredRows(rows)
    setMissedCount(missed)
    setColumnMapping(autoDetectColumnMapping(parsedHeaders))
    setStage('map')
  }

  const csvSubstanceValues = useMemo(() => {
    if (!columnMapping.substance) return []
    const idx = headers.indexOf(columnMapping.substance)
    if (idx === -1) return []
    return Array.from(new Set(filteredRows.map((r) => r[idx]).filter(Boolean)))
  }, [columnMapping.substance, headers, filteredRows])

  // Auto-match when the substance column changes; keep manual choices otherwise.
  useEffect(() => {
    setSubstanceMapping((prev) => {
      const next: SubstanceMapping = {}
      for (const v of csvSubstanceValues) next[v] = prev[v] !== undefined ? prev[v] : findAutoMatch(v, substances)
      return next
    })
  }, [csvSubstanceValues, substances])

  function createSubstanceFor(csvValue: string) {
    try {
      const s = addSubstance({ name: csvValue.trim(), color: PALETTE[substances.length % PALETTE.length] })
      setSubstanceMapping((m) => ({ ...m, [csvValue]: s.id }))
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Could not create substance')
    }
  }

  const subIdx = columnMapping.substance ? headers.indexOf(columnMapping.substance) : -1
  const mappedCount = subIdx === -1 ? 0 : filteredRows.filter((row) => substanceMapping[row[subIdx]] != null).length
  const canImport = columnMapping.date !== null && columnMapping.substance !== null && mappedCount > 0

  function handleImport() {
    setImportError(null)
    try {
      const built = buildImportRows(headers, filteredRows, columnMapping, substanceMapping)
      const res = importRows(built.rows)
      setResult({ ...res, unusable: built.unusable })
      setStage('done')
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Import failed')
    }
  }

  function reset() {
    setStage('upload')
    setFilteredRows([])
    setHeaders([])
    setResult(null)
    setStreaksDetected(false)
    setSubstanceMapping({})
    setImportError(null)
  }

  const col = (c: string | null) => (c ? headers.indexOf(c) : -1)

  return (
    <div className="space-y-6">
      {stage === 'upload' && <CsvDropzone onParsed={handleParsed} />}

      {stage === 'map' && (
        <>
          {streaksDetected && (
            <div className="rounded-xl border border-green-500/20 bg-green-500/5 px-4 py-3 text-sm text-green-400">
              <span className="font-medium">Streaks format detected.</span> {filteredRows.length} completed entries found.
              {missedCount > 0 && <span className="text-green-400/60"> {missedCount} &quot;missed&quot; entries excluded.</span>}
            </div>
          )}

          <Card padding="none">
            <div className="px-5 py-4 border-b border-white/[0.07]">
              <p className="text-sm font-medium text-white">Preview — {filteredRows.length} data rows</p>
              <p className="text-xs text-white/40 mt-0.5">Showing first 10 rows with parsed dose</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-white/[0.07]">
                    {['Date', 'Substance', 'Notes', 'Parsed dose', 'Parsed unit'].map((h) => (
                      <th key={h} className="px-4 py-2.5 text-left text-xs font-medium text-white/40 uppercase tracking-wider whitespace-nowrap">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.04]">
                  {filteredRows.slice(0, 10).map((row, i) => {
                    const notesIdx = col(columnMapping.notes)
                    const dateIdx = col(columnMapping.date)
                    const rawNotes = notesIdx !== -1 ? row[notesIdx]?.trim() : ''
                    const parsed = parseRowDose(row, headers, columnMapping)
                    return (
                      <tr key={i} className="hover:bg-white/[0.02]">
                        <td className="px-4 py-2.5 text-white/60 font-mono text-xs whitespace-nowrap">{dateIdx !== -1 ? row[dateIdx] || '—' : '—'}</td>
                        <td className="px-4 py-2.5 text-white/80 text-xs whitespace-nowrap">{subIdx !== -1 ? row[subIdx] || '—' : '—'}</td>
                        <td className="px-4 py-2.5 text-white/50 text-xs max-w-[200px] truncate">{rawNotes || '—'}</td>
                        <td className="px-4 py-2.5 font-mono text-xs whitespace-nowrap">
                          <span className={parsed.dose !== null ? 'text-green-400' : 'text-white/25'}>{parsed.dose ?? '—'}</span>
                        </td>
                        <td className="px-4 py-2.5 font-mono text-xs whitespace-nowrap">
                          <span className={parsed.unit ? 'text-green-400' : 'text-white/25'}>{parsed.unit ?? '—'}</span>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </Card>

          <Card>
            <ColumnMapper headers={headers} mapping={columnMapping} onChange={setColumnMapping} />
          </Card>

          {csvSubstanceValues.length > 0 && (
            <Card>
              <SubstanceMapper
                csvValues={csvSubstanceValues}
                substances={substances}
                mapping={substanceMapping}
                onChange={setSubstanceMapping}
                onCreate={createSubstanceFor}
              />
            </Card>
          )}

          {importError && (
            <p className="text-sm text-red-400 bg-red-400/10 border border-red-400/20 rounded-lg px-4 py-3">{importError}</p>
          )}

          <div className="flex items-center gap-3">
            <button
              onClick={handleImport}
              disabled={!canImport}
              className="bg-white text-black font-medium rounded-xl px-6 py-2.5 text-sm hover:bg-white/90 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              {`Import ${mappedCount} rows`}
            </button>
            <button onClick={reset} className="text-sm text-white/40 hover:text-white/60 transition-colors">Start over</button>
          </div>
        </>
      )}

      {stage === 'done' && result && (
        <Card>
          <div className="text-center py-6">
            <div className="w-12 h-12 rounded-2xl bg-green-500/10 border border-green-500/20 flex items-center justify-center mx-auto mb-4">
              <svg className="w-6 h-6 text-green-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
            </div>
            <h3 className="text-lg font-medium text-white mb-2">Import complete</h3>
            <p className="text-white/60 text-sm">
              Imported <span className="text-white font-mono">{result.imported}</span> rows.
              {result.skipped > 0 && <> Skipped <span className="text-white/50 font-mono">{result.skipped}</span> duplicates.</>}
              {result.unusable > 0 && <> Left out <span className="text-white/50 font-mono">{result.unusable}</span> rows with an unreadable date or unmapped substance.</>}
            </p>
            <p className="text-white/35 text-xs mt-2">Watch the status in the top bar until it says Saved.</p>
            <div className="flex items-center justify-center gap-3 mt-6">
              <Link href="/" className="bg-white text-black font-medium rounded-xl px-5 py-2 text-sm hover:bg-white/90 transition-colors">View dashboard</Link>
              <button onClick={reset} className="text-sm text-white/40 hover:text-white/60 transition-colors">Import another file</button>
            </div>
          </div>
        </Card>
      )}
    </div>
  )
}
