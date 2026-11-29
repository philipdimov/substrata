import type { Substance, Frequency, LogWithSubstance } from '@/lib/types'
import { formatDose, averageOf, getMostActiveDay } from '@/lib/utils'
import { parseISO, format, differenceInWeeks, differenceInMonths, startOfWeek, startOfMonth } from 'date-fns'

interface StatsCardProps {
  substance: Substance
  logs: LogWithSubstance[]
  streak: number
  frequency: Frequency
}

function StatItem({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[11px] uppercase tracking-wider text-white/35 mb-1">{label}</p>
      <p className="text-sm font-mono text-white/85">{value}</p>
    </div>
  )
}

function computeFrequencyStats(
  substanceLogs: LogWithSubstance[],
  frequency: Frequency
): { avgPerPeriod: string; usedProportion: string } {
  if (substanceLogs.length === 0) return { avgPerPeriod: '—', usedProportion: '—' }

  const first = parseISO(substanceLogs[0].logged_at)
  const now = new Date()

  let totalPeriods: number
  let unit: string
  let getPeriodKey: (loggedAt: string) => string

  if (frequency === 'week') {
    totalPeriods = Math.max(1, differenceInWeeks(now, startOfWeek(first, { weekStartsOn: 1 })) + 1)
    unit = 'wk'
    getPeriodKey = (la) => format(startOfWeek(parseISO(la), { weekStartsOn: 1 }), 'yyyy-MM-dd')
  } else if (frequency === 'month') {
    totalPeriods = Math.max(1, differenceInMonths(startOfMonth(now), startOfMonth(first)) + 1)
    unit = 'mo'
    getPeriodKey = (la) => format(parseISO(la), 'yyyy-MM')
  } else {
    const startYear = first.getFullYear()
    const nowYear = now.getFullYear()
    totalPeriods = Math.max(1, nowYear - startYear + 1)
    unit = 'yr'
    getPeriodKey = (la) => format(parseISO(la), 'yyyy')
  }

  const usedPeriods = new Set(substanceLogs.map((l) => getPeriodKey(l.logged_at))).size
  const avg = substanceLogs.length / totalPeriods
  const pct = Math.round((usedPeriods / totalPeriods) * 100)

  return {
    avgPerPeriod: `${avg < 10 ? avg.toFixed(1) : Math.round(avg)}/${unit}`,
    usedProportion: `${pct}% of ${unit}s`,
  }
}

export default function StatsCard({ substance, logs, streak, frequency }: StatsCardProps) {
  const substanceLogs = logs.filter((l) => l.substance_id === substance.id)

  const avgDose = averageOf(substanceLogs.map((l) => l.dose))
  const avgRating = averageOf(substanceLogs.map((l) => l.rating))
  const mostActiveDay = getMostActiveDay(substanceLogs)
  const { avgPerPeriod, usedProportion } = computeFrequencyStats(substanceLogs, frequency)

  return (
    <div
      className="rounded-xl border p-4 transition-all duration-200"
      style={{
        borderColor: `${substance.color}25`,
        backgroundColor: `${substance.color}08`,
      }}
    >
      {/* Header */}
      <div className="flex items-center gap-2 mb-4">
        <span
          className="w-2 h-2 rounded-full flex-shrink-0"
          style={{ backgroundColor: substance.color }}
        />
        <h3 className="text-sm font-medium text-white">{substance.name}</h3>
      </div>

      {/* Stats grid */}
      <div className="grid grid-cols-2 gap-x-4 gap-y-3">
        <StatItem
          label="Total logs"
          value={substanceLogs.length === 0 ? '—' : String(substanceLogs.length)}
        />
        <StatItem
          label="Avg dose"
          value={avgDose !== null ? formatDose(avgDose, null) : '—'}
        />
        <StatItem
          label="Avg rating"
          value={avgRating !== null ? `${avgRating.toFixed(1)} / 10` : '—'}
        />
        <StatItem label="Active day" value={mostActiveDay ?? '—'} />
        <StatItem label="Avg / period" value={avgPerPeriod} />
        <StatItem label="Used in" value={usedProportion} />
      </div>

      {/* Streak — only shown for first card */}
      {streak > 0 && (
        <div className="mt-3 pt-3 border-t border-white/[0.06]">
          <StatItem
            label="Current streak"
            value={`${streak} day${streak === 1 ? '' : 's'}`}
          />
        </div>
      )}
    </div>
  )
}
