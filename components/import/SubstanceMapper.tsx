'use client'

import type { Substance, SubstanceMapping } from '@/lib/types'

interface SubstanceMappingProps {
  csvValues: string[]
  substances: Substance[]
  mapping: SubstanceMapping
  onChange: (mapping: SubstanceMapping) => void
  onCreate: (csvValue: string) => void
}

export default function SubstanceMapper({
  csvValues,
  substances,
  mapping,
  onChange,
  onCreate,
}: SubstanceMappingProps) {
  function handleChange(csvValue: string, substanceId: string) {
    if (substanceId === '__create__') return onCreate(csvValue)
    onChange({ ...mapping, [csvValue]: substanceId === '' ? null : substanceId })
  }

  if (csvValues.length === 0) return null

  return (
    <div className="space-y-3">
      <p className="text-xs text-white/40 uppercase tracking-wider font-medium">
        Map substances ({csvValues.length} unique values)
      </p>
      <div className="space-y-2">
        {csvValues.map((csvValue) => {
          const currentValue = mapping[csvValue]
          return (
            <div key={csvValue} className="flex items-center gap-2 sm:gap-3">
              <span className="text-sm text-white/60 font-mono w-24 sm:w-auto sm:min-w-[120px] truncate">
                {csvValue}
              </span>
              <span className="text-white/25 text-sm">→</span>
              <select
                value={currentValue ?? ''}
                onChange={(e) => handleChange(csvValue, e.target.value)}
                style={{ colorScheme: 'dark' }}
              className={`flex-1 min-w-0 bg-[#18181c] border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-white/25 transition-colors ${
                  currentValue
                    ? 'border-white/15 text-white'
                    : 'border-red-500/20 text-white/40'
                }`}
              >
                <option value="">— skip this substance —</option>
                <option value="__create__">+ Create &quot;{csvValue}&quot;</option>
                {substances.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              {currentValue && (
                <span
                  className="w-2 h-2 rounded-full flex-shrink-0"
                  style={{
                    backgroundColor:
                      substances.find((s) => s.id === currentValue)?.color ?? '#fff',
                  }}
                />
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

