'use client'

import { useState } from 'react'
import Link from 'next/link'
import { format, parseISO } from 'date-fns'
import type { LogWithSubstance, Substance } from '@/lib/types'
import { useStore } from '@/lib/store'
import { formatDose } from '@/lib/utils'
import Card from '@/components/ui/Card'
import EditLogForm from '@/components/logs/EditLogForm'

interface DayModalProps {
  day: Date
  logs: LogWithSubstance[]
  substances: Substance[]
  usedUnits: string[]
  unsavedIds: Set<string>
  onClose: () => void
}

export default function DayModal({ day, logs, substances, usedUnits, unsavedIds, onClose }: DayModalProps) {
  const { deleteLog } = useStore()
  const [editingId, setEditingId] = useState<string | null>(null)
  const [confirmId, setConfirmId] = useState<string | null>(null)

  function handleDelete(id: string) {
    if (confirmId !== id) {
      setConfirmId(id)
      return
    }
    deleteLog(id)
    setConfirmId(null)
    if (logs.length === 1) onClose()
  }

  const addLogUrl = `/log?date=${format(day, "yyyy-MM-dd'T'12:00")}`

  return (
    <Card padding="none">
      <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.07]">
        <div>
          <h3 className="text-sm font-medium text-white">
            {format(day, 'EEEE, d MMMM yyyy')}
          </h3>
          <p className="text-xs text-white/40 mt-0.5">
            {logs.length === 0 ? 'No logs' : `${logs.length} log${logs.length === 1 ? '' : 's'}`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href={addLogUrl}
            className="text-xs text-white/50 hover:text-white border border-white/10 hover:border-white/20 rounded-lg px-3 py-1.5 transition-colors"
          >
            + Add entry
          </Link>
          <button
            onClick={onClose}
            className="w-7 h-7 flex items-center justify-center rounded-lg text-white/40 hover:text-white hover:bg-white/8 transition-colors text-lg leading-none"
          >
            ×
          </button>
        </div>
      </div>

      {logs.length === 0 ? (
        <div className="px-5 py-8 text-center text-white/30 text-sm">
          No entries for this day.{' '}
          <Link href={addLogUrl} className="text-white/50 underline underline-offset-2">Add one.</Link>
        </div>
      ) : (
        <div className="divide-y divide-white/[0.05]">
          {logs.map((log) => {
            const s = log.substances
            const isEditing = editingId === log.id

            return (
              <div key={log.id}>
                {isEditing ? (
                  <div className="p-4">
                    <EditLogForm
                      log={log}
                      substances={substances}
                      usedUnits={usedUnits}
                      onSave={() => setEditingId(null)}
                      onCancel={() => setEditingId(null)}
                    />
                  </div>
                ) : (
                  <div className="flex items-start gap-3 px-5 py-3.5">
                    <span
                      className="w-2.5 h-2.5 rounded-full flex-shrink-0 mt-1"
                      style={{ backgroundColor: s.color }}
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-medium text-white">{s.name}</span>
                        {unsavedIds.has(log.id) && <span className="text-[10px] text-amber-300/80">unsaved</span>}
                        {log.dose !== null && (
                          <span className="text-xs font-mono text-white/50">
                            {log.doses && log.doses.length > 1
                              ? log.doses.map((d) => formatDose(d.value, d.unit)).join(' + ')
                              : formatDose(log.dose, log.dose_unit)}
                          </span>
                        )}
                        {log.rating !== null && (
                          <span className="text-xs text-white/35">{log.rating}/10</span>
                        )}
                        <span className="text-xs text-white/30 font-mono">
                          {format(parseISO(log.logged_at), 'HH:mm')}
                        </span>
                      </div>
                      {log.notes && (
                        <p className="text-xs text-white/45 mt-0.5 truncate">{log.notes}</p>
                      )}
                      {log.location && (
                        <p className="text-xs text-white/30 mt-0.5">{log.location}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-1 flex-shrink-0">
                      <button
                        onClick={() => { setEditingId(log.id); setConfirmId(null) }}
                        className="text-xs text-white/30 hover:text-white/60 px-2 py-1 rounded transition-colors"
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => handleDelete(log.id)}
                        className={`text-xs px-2 py-1 rounded transition-colors ${
                          confirmId === log.id
                            ? 'text-red-400 bg-red-400/10'
                            : 'text-white/25 hover:text-white/50'
                        }`}
                      >
                        {confirmId === log.id ? 'Confirm?' : '×'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </Card>
  )
}
