'use client'

import { useState } from 'react'
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts'
import type { Substance, Frequency, LogWithSubstance } from '@/lib/types'
import { processLogsForFrequencyChart } from '@/lib/utils'

interface ChartPanelProps {
  logs: LogWithSubstance[]
  substances: Substance[]
  activeSubstanceIds: Set<string>
  frequency: Frequency
}

function frequencyLabel(f: Frequency) {
  switch (f) {
    case 'week': return 'week of'
    case 'month': return 'month of'
    case 'year': return 'year'
  }
}

function linearRegression(values: number[]): { slope: number; intercept: number } {
  const n = values.length
  if (n < 2) return { slope: 0, intercept: values[0] ?? 0 }
  let sumX = 0, sumY = 0, sumXY = 0, sumX2 = 0
  for (let i = 0; i < n; i++) {
    sumX += i; sumY += values[i]; sumXY += i * values[i]; sumX2 += i * i
  }
  const denom = n * sumX2 - sumX * sumX
  if (denom === 0) return { slope: 0, intercept: sumY / n }
  const slope = (n * sumXY - sumX * sumY) / denom
  return { slope, intercept: (sumY - slope * sumX) / n }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function CustomTooltip({ active, payload, label, frequency }: { active?: boolean; payload?: any[]; label?: string; frequency: Frequency }) {
  if (!active || !payload?.length) return null

  const real = payload.filter((p) => !String(p.name ?? '').endsWith('_trend'))
  const visible = [...real.filter((p) => p.value > 0)].sort((a, b) => b.value - a.value)
  const zeros = real.filter((p) => p.value === 0)

  return (
    <div className="bg-[#1c1c21] border border-white/15 rounded-xl px-4 py-3 text-sm shadow-2xl min-w-[160px]">
      <p className="text-white/40 text-xs mb-2 capitalize">{frequencyLabel(frequency)} {label}</p>
      {visible.map((entry) => (
        <div key={entry.name} className="flex items-center gap-2 py-0.5">
          <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: entry.color }} />
          <span className="text-white/80 text-xs">{entry.name}</span>
          <span className="ml-auto text-xs font-mono text-white">{entry.value}×</span>
        </div>
      ))}
      {zeros.map((entry) => (
        <div key={entry.name} className="flex items-center gap-2 py-0.5">
          <span className="w-2 h-2 rounded-full flex-shrink-0 opacity-20" style={{ backgroundColor: entry.color }} />
          <span className="text-white/30 text-xs">{entry.name}</span>
          <span className="ml-auto text-xs font-mono text-white/20">—</span>
        </div>
      ))}
    </div>
  )
}

function yAxisTickFormatter(value: number): string {
  return Number.isInteger(value) ? String(value) : ''
}

export default function ChartPanel({
  logs,
  substances,
  activeSubstanceIds,
  frequency,
}: ChartPanelProps) {
  const [showTrendLines, setShowTrendLines] = useState(false)

  const rawData = processLogsForFrequencyChart(logs, substances, activeSubstanceIds, frequency)
  const activeSubstances = substances.filter((s) => activeSubstanceIds.has(s.id))

  // Shallow-copy each point so we can add trend keys without mutating the original
  const chartData = rawData.map((point) => ({ ...point }))

  if (showTrendLines) {
    for (const substance of activeSubstances) {
      const values = rawData.map((d) => Number(d[substance.name] ?? 0))
      const { slope, intercept } = linearRegression(values)
      chartData.forEach((point, i) => {
        point[`${substance.name}_trend`] = Math.max(0, intercept + slope * i)
      })
    }
  }

  if (chartData.length === 0 || logs.length === 0) {
    return (
      <div className="w-full h-72 flex items-center justify-center">
        <p className="text-white/25 text-sm">No data yet</p>
      </div>
    )
  }

  const maxVal = Math.max(
    1,
    ...chartData.flatMap((point) =>
      activeSubstances.map((s) => Number(point[s.name] ?? 0))
    )
  )

  return (
    <div>
      <div className="flex items-center justify-end mb-2">
        <button
          onClick={() => setShowTrendLines(!showTrendLines)}
          className={`text-xs px-2.5 py-1 rounded-lg border transition-colors ${
            showTrendLines
              ? 'border-white/20 bg-white/10 text-white/70'
              : 'border-white/[0.07] text-white/30 hover:text-white/50 hover:border-white/15'
          }`}
        >
          Trend lines
        </button>
      </div>
      <ResponsiveContainer width="100%" height={300}>
        <LineChart data={chartData} margin={{ top: 4, right: 16, bottom: 0, left: -8 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
          <XAxis
            dataKey="date"
            tick={{ fontSize: 11, fill: 'rgba(255,255,255,0.35)' }}
            tickLine={false}
            axisLine={{ stroke: 'rgba(255,255,255,0.08)' }}
            interval="preserveStartEnd"
          />
          <YAxis
            domain={[0, maxVal]}
            allowDecimals={false}
            tickFormatter={yAxisTickFormatter}
            tick={{ fontSize: 11, fill: 'rgba(255,255,255,0.35)' }}
            tickLine={false}
            axisLine={false}
            width={28}
          />
          <Tooltip
            content={(props) => <CustomTooltip {...props} frequency={frequency} />}
            cursor={{ stroke: 'rgba(255,255,255,0.08)', strokeWidth: 1 }}
          />
          {activeSubstances.length > 1 && (
            <Legend
              wrapperStyle={{ fontSize: 11, color: 'rgba(255,255,255,0.4)', paddingTop: 12 }}
            />
          )}
          {activeSubstances.map((substance) => (
            <Line
              key={substance.id}
              type="monotone"
              dataKey={substance.name}
              stroke={substance.color}
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 4, fill: substance.color, stroke: 'transparent' }}
            />
          ))}
          {showTrendLines && activeSubstances.map((substance) => (
            <Line
              key={`${substance.id}_trend`}
              type="linear"
              dataKey={`${substance.name}_trend`}
              name={`${substance.name}_trend`}
              stroke={substance.color}
              strokeWidth={1.5}
              strokeDasharray="6 4"
              strokeOpacity={0.4}
              dot={false}
              activeDot={false}
              legendType="none"
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}
