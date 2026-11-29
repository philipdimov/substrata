'use client'

import { useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { format, isValid, parseISO } from 'date-fns'
import type { DoseComponent } from '@/lib/types'
import { useStore } from '@/lib/store'
import { ToastContainer, useToast } from '@/components/ui/Toast'
import Card from '@/components/ui/Card'

function RatingSelector({
  value,
  onChange,
}: {
  value: number | null
  onChange: (v: number | null) => void
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
        <button
          key={n}
          type="button"
          onClick={() => onChange(value === n ? null : n)}
          className={`w-8 h-8 rounded-md text-xs font-medium transition-all ${
            value !== null && n <= value
              ? 'bg-white text-black'
              : 'bg-white/8 text-white/40 hover:bg-white/15'
          }`}
        >
          {n}
        </button>
      ))}
      {value !== null && (
        <span className="text-xs text-white/40 ml-1 font-mono">{value} / 10</span>
      )}
    </div>
  )
}

function localNow(): string {
  return format(new Date(), "yyyy-MM-dd'T'HH:mm")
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
  const total = allSameUnit
    ? parsed.reduce((s, r) => s + r.value, 0)
    : parsed[0].value

  return {
    dose: total,
    dose_unit: parsed[0].unit,
    doses: parsed.length > 1 ? parsed : null,
  }
}

/** Pre-fills the date from ?date=yyyy-MM-ddTHH:mm (used by the calendar's "Add entry"). */
function initialDate(param: string | null): string {
  if (param && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(param) && isValid(parseISO(param))) return param
  return localNow()
}

export default function LogForm() {
  const { substances, usedUnits, addLog } = useStore()
  const searchParams = useSearchParams()
  const [substanceId, setSubstanceId] = useState(substances[0]?.id ?? '')
  const [loggedAt, setLoggedAt] = useState(() => initialDate(searchParams.get('date')))
  const [doseRows, setDoseRows] = useState<DoseRow[]>([{ value: '', unit: 'mg' }])
  const [rating, setRating] = useState<number | null>(null)
  const [notes, setNotes] = useState('')
  const [location, setLocation] = useState('')
  const [validationError, setValidationError] = useState<string | null>(null)
  const { toasts, showToast, dismissToast } = useToast()

  const BASE_UNITS = ['mg', 'g', 'μg', 'ml', 'tab', 'pill', 'capsule', 'balloon', 'dose', 'line', 'bump', 'drink', 'pint', 'glass']
  const unitOptions = [...new Set([...BASE_UNITS, ...usedUnits])].sort()

  function addDoseRow() {
    setDoseRows((prev) => [...prev, { value: '', unit: prev[prev.length - 1].unit }])
  }

  function removeDoseRow(i: number) {
    setDoseRows((prev) => prev.filter((_, j) => j !== i))
  }

  function updateDoseRow(i: number, field: keyof DoseRow, val: string) {
    setDoseRows((prev) => prev.map((row, j) => (j === i ? { ...row, [field]: val } : row)))
  }

  function resetForm() {
    setLoggedAt(localNow())
    setDoseRows([{ value: '', unit: 'mg' }])
    setRating(null)
    setNotes('')
    setLocation('')
    setValidationError(null)
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setValidationError(null)

    if (!substanceId) {
      setValidationError('Please select a substance.')
      return
    }

    for (const row of doseRows) {
      if (row.value.trim() !== '') {
        const v = parseFloat(row.value)
        if (isNaN(v) || v <= 0) {
          setValidationError('Each dose must be a positive number.')
          return
        }
      }
    }

    const { dose, dose_unit, doses } = computeDoseValues(doseRows)

    try {
      addLog({
        substance_id: substanceId,
        logged_at: new Date(loggedAt).toISOString(),
        dose,
        dose_unit,
        doses,
        rating,
        notes: notes.trim() || null,
        location: location.trim() || null,
      })
      showToast('Entry logged — syncing to GitHub')
      resetForm()
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save entry', 'error')
    }
  }

  // Compute total for display
  const parsedForTotal = doseRows
    .map((r) => ({ value: parseFloat(r.value), unit: r.unit }))
    .filter((r) => !isNaN(r.value) && r.value > 0)
  const allSameUnit = parsedForTotal.length > 1 && new Set(parsedForTotal.map((r) => r.unit)).size === 1
  const displayTotal = allSameUnit
    ? `${parsedForTotal.reduce((s, r) => s + r.value, 0)}${parsedForTotal[0].unit}`
    : null

  return (
    <>
      <Card>
        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Substance */}
          <div>
            <label className="field-label">Substance</label>
            <div className="flex flex-wrap gap-2 mt-2">
              {substances.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSubstanceId(s.id)}
                  className={`px-4 py-2 rounded-xl text-sm font-medium border transition-all ${
                    substanceId === s.id
                      ? 'border-white/30 text-white'
                      : 'border-white/10 text-white/40 hover:border-white/20 hover:text-white/60'
                  }`}
                  style={
                    substanceId === s.id
                      ? { borderColor: `${s.color}50`, backgroundColor: `${s.color}18`, color: s.color }
                      : undefined
                  }
                >
                  {s.name}
                </button>
              ))}
            </div>
          </div>

          {/* Date & time */}
          <div>
            <label htmlFor="loggedAt" className="field-label">Date & time</label>
            <input
              id="loggedAt"
              type="datetime-local"
              required
              value={loggedAt}
              onChange={(e) => setLoggedAt(e.target.value)}
              className="field-input mt-1.5"
            />
          </div>

          {/* Dose — multi-row */}
          <div>
            <label className="field-label">
              Dose
              <span className="text-white/25 ml-1 normal-case font-normal">— optional</span>
            </label>
            <div className="mt-1.5 space-y-2">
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
                    className="bg-[#18181c] border border-white/[0.12] rounded-r-xl px-3 text-sm text-white/70 focus:outline-none focus:border-white/25 transition-colors"
                  >
                    {unitOptions.map((u) => (
                      <option key={u} value={u}>{u}</option>
                    ))}
                  </select>
                  {doseRows.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeDoseRow(i)}
                      className="w-8 h-8 flex items-center justify-center flex-shrink-0 text-white/30 hover:text-white/70 text-xl leading-none transition-colors"
                    >
                      ×
                    </button>
                  )}
                </div>
              ))}
            </div>
            <div className="flex items-center justify-between mt-2">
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
            <label className="field-label">
              Rating
              <span className="text-white/25 ml-1 normal-case font-normal">— optional</span>
            </label>
            <div className="mt-2">
              <RatingSelector value={rating} onChange={setRating} />
            </div>
          </div>

          {/* Notes */}
          <div>
            <label htmlFor="notes" className="field-label">
              Notes
              <span className="text-white/25 ml-1 normal-case font-normal">— optional</span>
            </label>
            <textarea
              id="notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="How was it? Context?"
              rows={3}
              className="field-input mt-1.5 resize-none"
            />
          </div>

          {/* Location */}
          <div>
            <label htmlFor="location" className="field-label">
              Location
              <span className="text-white/25 ml-1 normal-case font-normal">— optional</span>
            </label>
            <input
              id="location"
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g. Home, Pub, Work"
              className="field-input mt-1.5"
            />
          </div>

          {validationError && (
            <p className="text-sm text-red-400 bg-red-400/10 border border-red-400/20 rounded-lg px-3 py-2">
              {validationError}
            </p>
          )}

          <button
            type="submit"
            className="w-full bg-white text-black font-medium rounded-xl py-3 hover:bg-white/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            Save entry
          </button>
        </form>
      </Card>

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </>
  )
}
