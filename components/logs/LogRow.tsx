'use client'

import { useState } from 'react'
import type { LogWithSubstance } from '@/lib/types'
import { formatDateTime, formatDose } from '@/lib/utils'
import { useStore } from '@/lib/store'

interface LogRowProps {
  log: LogWithSubstance
}

function RatingDots({ rating }: { rating: number | null }) {
  if (rating === null) return <span className="text-white/25 font-mono text-sm">—</span>

  return (
    <span className="text-xs font-mono text-white/60">
      {rating} / 10
    </span>
  )
}

export default function LogRow({ log }: LogRowProps) {
  const { deleteLog, unsavedIds } = useStore()
  const [confirming, setConfirming] = useState(false)
  const unsaved = unsavedIds.has(log.id)

  function handleDelete() {
    if (!confirming) {
      setConfirming(true)
      return
    }
    setConfirming(false)
    deleteLog(log.id)
  }

  const substance = log.substances

  function doseDisplay(): string {
    if (log.doses && log.doses.length > 1) {
      return log.doses.map((d) => formatDose(d.value, d.unit)).join(' + ')
    }
    if (log.dose !== null) return formatDose(log.dose, log.dose_unit)
    return '—'
  }

  return (
    <div className="px-4 py-3">
      {/* Mobile layout */}
      <div className="sm:hidden space-y-1">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span
              className="w-2 h-2 rounded-full flex-shrink-0"
              style={{ backgroundColor: substance.color }}
            />
            <span className="text-sm text-white font-medium">{substance.name}</span>
            {unsaved && <span className="text-[10px] text-amber-300/80">unsaved</span>}
            {log.dose !== null && (
              <span className="text-xs font-mono text-white/50">
                {doseDisplay()}
              </span>
            )}
          </div>
          <button
            onClick={handleDelete}
            className={`text-xs px-2 py-1 rounded transition-colors ${
              confirming
                ? 'text-red-400 bg-red-400/10'
                : 'text-white/25 hover:text-white/50'
            }`}
          >
            {confirming ? 'Confirm?' : '×'}
          </button>
        </div>
        <div className="flex items-center gap-3 text-xs text-white/40 pl-4">
          <span>{formatDateTime(log.logged_at)}</span>
          {log.rating !== null && <span>{log.rating}/10</span>}
          {log.location && <span>{log.location}</span>}
        </div>
        {log.notes && (
          <p className="text-xs text-white/40 pl-4 truncate max-w-xs">{log.notes}</p>
        )}
      </div>

      {/* Desktop layout */}
      <div className="hidden sm:grid grid-cols-[1.5fr_1fr_0.7fr_0.7fr_1.5fr_0.8fr_40px] gap-4 items-center">
        <span className="text-sm text-white/60 font-mono">
          {formatDateTime(log.logged_at)}
        </span>

        <div className="flex items-center gap-2">
          <span
            className="w-1.5 h-1.5 rounded-full flex-shrink-0"
            style={{ backgroundColor: substance.color }}
          />
          <span className="text-sm text-white/80">{substance.name}</span>
          {unsaved && <span className="text-[10px] text-amber-300/80" title="Not yet saved to GitHub">unsaved</span>}
        </div>

        <span className="text-sm font-mono text-white/60">
          {doseDisplay()}
        </span>

        <RatingDots rating={log.rating} />

        <span className="text-sm text-white/50 truncate" title={log.notes ?? ''}>
          {log.notes || '—'}
        </span>

        <span className="text-sm text-white/50 truncate">
          {log.location || '—'}
        </span>

        <button
          onClick={handleDelete}
          className={`text-xs transition-colors text-right ${
            confirming
              ? 'text-red-400 font-medium'
              : 'text-white/20 hover:text-white/50'
          }`}
          title={confirming ? 'Click again to confirm delete' : 'Delete'}
        >
          {confirming ? '✓?' : '×'}
        </button>
      </div>

      {/* Cancel confirm on blur — clicking anywhere else cancels */}
      {confirming && (
        <div
          className="fixed inset-0 z-[-1] cursor-default"
          onClick={() => setConfirming(false)}
        />
      )}
    </div>
  )
}
