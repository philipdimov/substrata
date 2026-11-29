'use client'

import { useState } from 'react'
import { format, parseISO } from 'date-fns'
import type { LogWithSubstance, Substance, DoseComponent } from '@/lib/types'
import { useStore } from '@/lib/store'

interface EditLogFormProps {
  log: LogWithSubstance
  substances: Substance[]
  usedUnits?: string[]
  onSave: () => void
  onCancel: () => void
}

function RatingSelector({ value, onChange }: { value: number | null; onChange: (v: number | null) => void }) {
  return (
    <div className="flex items-center gap-1 flex-wrap">
      {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
        <button
          key={n}
          type="button"
          onClick={() => onChange(value === n ? null : n)}
          className={`w-7 h-7 rounded text-xs font-medium transition-all ${
            value !== null && n <= value
              ? 'bg-white text-black'
              : 'bg-white/8 text-white/40 hover:bg-white/15'
          }`}
        >
          {n}
        </button>
      ))}
    </div>
  )
}

type DoseRow = { value: string; unit: string }

function computeDoseValues(rows: DoseRow[]): {
  dose: number | null
  dose_unit: string | null
  doses: DoseComponent[] | null
} {
  const parsed = rows
    .map((r) => ({ value: parseFloat(r.value), unit: r.unit }))
    .filter((r) => !isNaN(r.value) && r.value > 0)

  if (parsed.length === 0) return { dose: null, dose_unit: null, doses: null }

  const allSameUnit = new Set(parsed.map((r) => r.unit)).size === 1
  const total = allSameUnit ? parsed.reduce((s, r) => s + r.value, 0) : parsed[0].value

  return {
    dose: total,
    dose_unit: parsed[0].unit,
    doses: parsed.length > 1 ? parsed : null,
  }
}

export default function EditLogForm({ log, substances, usedUnits = [], onSave, onCancel }: EditLogFormProps) {
  const { updateLog } = useStore()
  const [substanceId, setSubstanceId] = useState(log.substance_id)
  const [loggedAt, setLoggedAt] = useState(format(parseISO(log.logged_at), "yyyy-MM-dd'T'HH:mm"))
  const [doseRows, setDoseRows] = useState<DoseRow[]>(() => {
    if (log.doses && log.doses.length > 0) {
      return log.doses.map((d) => ({ value: String(d.value), unit: d.unit }))
    }
    if (log.dose !== null) {
      return [{ value: String(log.dose), unit: log.dose_unit ?? 'mg' }]
    }
    return [{ value: '', unit: 'mg' }]
  })
  const [rating, setRating] = useState<number | null>(log.rating)
  const [notes, setNotes] = useState(log.notes ?? '')
  const [location, setLocation] = useState(log.location ?? '')
  const [error, setError] = useState<string | null>(null)

  const BASE_UNITS = ['mg', 'g', 'μg', 'ml', 'tab', 'pill', 'capsule', 'balloon', 'dose', 'line', 'bump', 'drink', 'pint', 'glass']
  const unitOptions = [...new Set([
    ...BASE_UNITS,
    ...usedUnits,
    ...(log.dose_unit ? [log.dose_unit] : []),
  ])].sort()

  function addDoseRow() {
    setDoseRows((prev) => [...prev, { value: '', unit: prev[prev.length - 1].unit }])
  }

  function removeDoseRow(i: number) {
    setDoseRows((prev) => prev.filter((_, j) => j !== i))
  }

  function updateDoseRow(i: number, field: keyof DoseRow, val: string) {
    setDoseRows((prev) => prev.map((row, j) => (j === i ? { ...row, [field]: val } : row)))
  }

  // Total for display
  const parsedForTotal = doseRows
    .map((r) => ({ value: parseFloat(r.value), unit: r.unit }))
    .filter((r) => !isNaN(r.value) && r.value > 0)
  const allSameUnit = parsedForTotal.length > 1 && new Set(parsedForTotal.map((r) => r.unit)).size === 1
  const displayTotal = allSameUnit
    ? `${parsedForTotal.reduce((s, r) => s + r.value, 0)}${parsedForTotal[0].unit}`
    : null

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()

    for (const row of doseRows) {
      if (row.value.trim() !== '') {
        const v = parseFloat(row.value)
        if (isNaN(v) || v <= 0) {
          setError('Each dose must be a positive number.')
          return
        }
      }
    }

    const { dose, dose_unit, doses } = computeDoseValues(doseRows)

    setError(null)
    try {
      updateLog(log.id, {
        substance_id: substanceId,
        logged_at: new Date(loggedAt).toISOString(),
        dose,
        dose_unit,
        doses,
        rating,
        notes: notes.trim() || null,
        location: location.trim() || null,
      })
      onSave()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save')
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <p className="text-xs font-medium text-white/50 uppercase tracking-wider mb-3">Edit entry</p>

      {/* Substance */}
      <div>
        <label className="field-label">Substance</label>
        <select
          value={substanceId}
          onChange={(e) => setSubstanceId(e.target.value)}
          className="field-input mt-1"
          style={{ colorScheme: 'dark' }}
        >
          {substances.map((s) => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </select>
      </div>

      {/* Date/time */}
      <div>
        <label className="field-label">Date & time</label>
        <input
          type="datetime-local"
          value={loggedAt}
          onChange={(e) => setLoggedAt(e.target.value)}
          className="field-input mt-1"
        />
      </div>

      {/* Dose — multi-row */}
      <div>
        <label className="field-label">Dose</label>
        <div className="mt-1 space-y-1.5">
          {doseRows.map((row, i) => (
            <div key={i} className="flex items-center gap-2">
              <input
                type="number"
                min="0"
                step="any"
                value={row.value}
                onChange={(e) => updateDoseRow(i, 'value', e.target.value)}
                placeholder="Amount"
                className="field-input rounded-r-none flex-1 border-r-0"
              />
              <select
                value={row.unit}
                onChange={(e) => updateDoseRow(i, 'unit', e.target.value)}
                style={{ colorScheme: 'dark' }}
                className="bg-[#18181c] border border-white/[0.12] rounded-r-xl px-2 text-sm text-white/70 focus:outline-none"
              >
                {unitOptions.map((u) => (
                  <option key={u} value={u}>{u}</option>
                ))}
              </select>
              {doseRows.length > 1 && (
                <button
                  type="button"
                  onClick={() => removeDoseRow(i)}
                  className="w-7 h-7 flex items-center justify-center flex-shrink-0 text-white/30 hover:text-white/70 text-lg leading-none transition-colors"
                >
                  ×
                </button>
              )}
            </div>
          ))}
        </div>
        <div className="flex items-center justify-between mt-1.5">
          <button
            type="button"
            onClick={addDoseRow}
            className="text-xs text-white/40 hover:text-white/70 transition-colors"
          >
            + Add dose
          </button>
          {displayTotal && (
            <span className="text-xs text-white/40 font-mono">Total: {displayTotal}</span>
          )}
        </div>
      </div>

      {/* Rating */}
      <div>
        <label className="field-label mb-1.5 block">Rating</label>
        <RatingSelector value={rating} onChange={setRating} />
      </div>

      {/* Notes */}
      <div>
        <label className="field-label">Notes</label>
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={2}
          className="field-input mt-1 resize-none"
          placeholder="Notes…"
        />
      </div>

      {/* Location */}
      <div>
        <label className="field-label">Location</label>
        <input
          type="text"
          value={location}
          onChange={(e) => setLocation(e.target.value)}
          className="field-input mt-1"
          placeholder="Location…"
        />
      </div>

      {error && (
        <p className="text-xs text-red-400">{error}</p>
      )}

      <div className="flex items-center gap-2 pt-1">
        <button
          type="submit"
          className="bg-white text-black text-sm font-medium rounded-lg px-4 py-2 hover:bg-white/90 disabled:opacity-50 transition-colors"
        >
          Save
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="text-sm text-white/40 hover:text-white/70 px-3 py-2 transition-colors"
        >
          Cancel
        </button>
      </div>
    </form>
  )
}
