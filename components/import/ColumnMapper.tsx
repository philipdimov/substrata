'use client'

import type { ColumnMapping } from '@/lib/types'

interface ColumnMapperProps {
  headers: string[]
  mapping: ColumnMapping
  onChange: (mapping: ColumnMapping) => void
}

const FIELDS: { key: keyof ColumnMapping; label: string; required: boolean }[] = [
  { key: 'date', label: 'Date', required: true },
  { key: 'substance', label: 'Substance name', required: true },
  { key: 'dose', label: 'Dose / Count', required: false },
  { key: 'notes', label: 'Notes', required: false },
]

export default function ColumnMapper({ headers, mapping, onChange }: ColumnMapperProps) {
  function handleChange(key: keyof ColumnMapping, value: string) {
    onChange({ ...mapping, [key]: value === '' ? null : value })
  }

  return (
    <div className="space-y-3">
      <p className="text-xs text-white/40 uppercase tracking-wider font-medium">Map CSV columns</p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {FIELDS.map(({ key, label, required }) => (
          <div key={key}>
            <label className="block text-xs text-white/50 mb-1.5">
              {label}
              {required && <span className="text-red-400 ml-0.5">*</span>}
            </label>
            <select
              value={mapping[key] ?? ''}
              onChange={(e) => handleChange(key, e.target.value)}
              className="w-full bg-[#18181c] border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-white/25 transition-colors"
              style={{ colorScheme: 'dark' }}
            >
              <option value="">— not mapped —</option>
              {headers.map((h) => (
                <option key={h} value={h}>
                  {h}
                </option>
              ))}
            </select>
          </div>
        ))}
      </div>
    </div>
  )
}
