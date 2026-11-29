'use client'

import { useMemo, useState } from 'react'
import type { Frequency } from '@/lib/types'
import { useStore } from '@/lib/store'
import { computeStreak } from '@/lib/utils'
import Badge from '@/components/ui/Badge'
import Card from '@/components/ui/Card'
import ChartPanel from '@/components/charts/ChartPanel'
import StatsCard from '@/components/charts/StatsCard'
import LogTable from '@/components/logs/LogTable'
import CooccurrenceChart from '@/components/charts/CooccurrenceChart'


const FREQUENCIES: { label: string; value: Frequency; sub: string }[] = [
  { label: 'Week', value: 'week', sub: 'count per week' },
  { label: 'Month', value: 'month', sub: 'count per month' },
  { label: 'Year', value: 'year', sub: 'count per year' },
]

export default function DashboardClient() {
  const { substances, logs: allLogs } = useStore()
  const [frequency, setFrequency] = useState<Frequency>('month')
  // Substances the user has hidden; everything else (including newly added ones) is shown.
  const [hidden, setHidden] = useState<Set<string>>(new Set())
  const activeSubstanceIds = useMemo(
    () => new Set(substances.filter((s) => !hidden.has(s.id)).map((s) => s.id)),
    [substances, hidden]
  )
  const recentLogs = useMemo(() => allLogs.slice(-10).reverse(), [allLogs])

  function toggleSubstance(id: string) {
    setHidden((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else if (activeSubstanceIds.size > 1) next.add(id)
      return next
    })
  }

  const streak = computeStreak(allLogs)

  const selectedFreq = FREQUENCIES.find((f) => f.value === frequency)!

  return (
    <div className="space-y-6">
      {/* Header + frequency selector */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-4">
        <div className="flex-1">
          <h1 className="text-xl font-semibold text-white">Dashboard</h1>
          <p className="text-white/35 text-sm mt-0.5">{selectedFreq.sub}</p>
        </div>

        <div className="flex items-center gap-1 bg-surface border border-white/[0.07] rounded-xl p-1">
          {FREQUENCIES.map((f) => (
            <button
              key={f.value}
              onClick={() => setFrequency(f.value)}
              className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-all duration-200 ${
                frequency === f.value
                  ? 'bg-white/12 text-white'
                  : 'text-white/40 hover:text-white/70'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Substance filter chips */}
      <div className="flex flex-wrap gap-2">
        {substances.map((s) => (
          <Badge
            key={s.id}
            color={s.color}
            active={activeSubstanceIds.has(s.id)}
            onClick={() => toggleSubstance(s.id)}
          >
            {s.name}
          </Badge>
        ))}
      </div>

      {/* Main content grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Chart */}
        <Card className="lg:col-span-2" padding="md">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-medium text-white/60">
              Uses per {frequency}
            </h2>
          </div>
          <ChartPanel
            logs={allLogs}
            substances={substances}
            activeSubstanceIds={activeSubstanceIds}
            frequency={frequency}
          />
        </Card>

        {/* Stats */}
        <div className="space-y-3">
          {substances
            .filter((s) => activeSubstanceIds.has(s.id))
            .map((substance, i) => (
              <StatsCard
                key={substance.id}
                substance={substance}
                logs={allLogs}
                streak={i === 0 ? streak : 0}
                frequency={frequency}
              />
            ))}
        </div>
      </div>

      {/* Co-occurrence */}
      <Card>
          <div className="mb-4">
            <h2 className="text-sm font-medium text-white/60">Co-occurrence</h2>
            <p className="text-xs text-white/30 mt-0.5">
              Substances used on the same day — center number is shared days
            </p>
          </div>
          <CooccurrenceChart
            logs={allLogs}
            substances={substances}
            activeSubstanceIds={activeSubstanceIds}
          />
      </Card>

      {/* Recent logs table */}
      <div>
        <h2 className="text-sm font-medium text-white/60 mb-3">Recent logs</h2>
        <LogTable logs={recentLogs} />
      </div>
    </div>
  )
}
