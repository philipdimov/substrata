'use client'

import { useState } from 'react'
import { useStore } from '@/lib/store'
import Card from '@/components/ui/Card'
import { useToast, ToastContainer } from '@/components/ui/Toast'

const PRESET_COLORS = [
  '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#22c55e',
  '#94a3b8', '#06b6d4', '#a78bfa', '#f97316', '#f43f5e',
  '#fb923c', '#d97706', '#7c3aed', '#fbbf24', '#64748b',
  '#84cc16', '#3b82f6', '#6366f1', '#14b8a6', '#e11d48',
]

export default function SubstanceManager() {
  const { substances, logs, addSubstance, updateSubstance } = useStore()
  const [name, setName] = useState('')
  const [color, setColor] = useState('#ec4899')
  const [editing, setEditing] = useState<string | null>(null)
  const { toasts, showToast, dismissToast } = useToast()

  const counts = new Map<string, number>()
  for (const l of logs) counts.set(l.substance_id, (counts.get(l.substance_id) ?? 0) + 1)

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    try {
      addSubstance({ name: name.trim(), color })
      showToast(`"${name.trim()}" added`)
      setName('')
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to add substance', 'error')
    }
  }

  return (
    <>
      <div className="space-y-6">
        {/* Add new */}
        <Card>
          <h2 className="text-sm font-medium text-white mb-5">Add substance</h2>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="field-label">Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. GHB"
                className="field-input mt-1.5"
              />
            </div>

            {/* Color picker */}
            <div>
              <label className="field-label mb-2 block">Color</label>
              <div className="flex flex-wrap gap-2">
                {PRESET_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
                    className={`w-7 h-7 rounded-full transition-all ${
                      color === c ? 'ring-2 ring-white ring-offset-2 ring-offset-[#18181c] scale-110' : 'hover:scale-105'
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>

            {/* Preview */}
            <div className="flex items-center gap-2 py-2">
              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: color }} />
              <span className="text-sm text-white/70">{name || 'Substance name'}</span>
            </div>

            <button
              type="submit"
              disabled={!name.trim()}
              className="bg-white text-black font-medium rounded-xl px-5 py-2.5 text-sm hover:bg-white/90 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              Add substance
            </button>
          </form>
        </Card>

        {/* Existing list */}
        <Card padding="none">
          <div className="px-5 py-4 border-b border-white/[0.07]">
            <h2 className="text-sm font-medium text-white">{substances.length} substances</h2>
          </div>
          <div className="divide-y divide-white/[0.05]">
            {substances.map((s) => (
              <div key={s.id} className="px-5 py-3">
                <div className="flex items-center gap-3">
                  <span className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: s.color }} />
                  <span className="text-sm text-white flex-1">{s.name}</span>
                  <span className="text-xs text-white/30 font-mono">{counts.get(s.id) ?? 0} logs</span>
                  <button
                    onClick={() => setEditing(editing === s.id ? null : s.id)}
                    className="text-xs text-white/30 hover:text-white/60 px-2 py-1"
                  >
                    {editing === s.id ? 'Done' : 'Color'}
                  </button>
                </div>
                {editing === s.id && (
                  <div className="flex flex-wrap gap-2 mt-3 pl-6">
                    {PRESET_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        aria-label={`Use colour ${c}`}
                        onClick={() => updateSubstance(s.id, { color: c })}
                        className={`w-6 h-6 rounded-full ${s.color === c ? 'ring-2 ring-white ring-offset-2 ring-offset-[#18181c]' : ''}`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </Card>
      </div>

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </>
  )
}
