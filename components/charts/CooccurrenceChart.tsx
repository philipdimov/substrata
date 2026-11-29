'use client'

import { useMemo } from 'react'
import { format, parseISO } from 'date-fns'
import type { Substance, LogWithSubstance } from '@/lib/types'

interface CooccurrenceChartProps {
  logs: LogWithSubstance[]
  substances: Substance[]
  activeSubstanceIds: Set<string>
}

interface Pair {
  subA: Substance
  subB: Substance
  onlyA: number
  onlyB: number
  both: number
}

function truncate(s: string, max = 9) {
  return s.length > max ? s.slice(0, max - 1) + '…' : s
}

function VennPair({ pair }: { pair: Pair }) {
  const { subA, subB, onlyA, onlyB, both } = pair

  // Geometry
  const R = 36       // circle radius
  const D = 50       // center-to-center distance
  const cx1 = R
  const cx2 = R + D
  const cy = R + 4
  const W = cx2 + R  // total width = 122
  const H = cy + R + 28 // circles + label space

  // Text x positions
  const leftX = cx1 - D * 0.28   // well inside left arc
  const midX = (cx1 + cx2) / 2   // midpoint of centers
  const rightX = cx2 + D * 0.28  // well inside right arc
  const textY = cy + 5

  return (
    <div className="flex flex-col items-center">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        width={W}
        height={H}
        style={{ overflow: 'visible' }}
      >
        {/* Filled circles */}
        <circle cx={cx1} cy={cy} r={R} fill={subA.color} fillOpacity={0.18} />
        <circle cx={cx2} cy={cy} r={R} fill={subB.color} fillOpacity={0.18} />
        {/* Strokes */}
        <circle cx={cx1} cy={cy} r={R} fill="none" stroke={subA.color} strokeOpacity={0.5} strokeWidth={1.5} />
        <circle cx={cx2} cy={cy} r={R} fill="none" stroke={subB.color} strokeOpacity={0.5} strokeWidth={1.5} />

        {/* Counts */}
        <text x={leftX} y={textY} textAnchor="middle" fontSize={13} fontFamily="ui-monospace,monospace" fill="rgba(255,255,255,0.75)">
          {onlyA}
        </text>
        <text x={midX} y={textY} textAnchor="middle" fontSize={15} fontFamily="ui-monospace,monospace" fill="rgba(255,255,255,0.95)" fontWeight="700">
          {both}
        </text>
        <text x={rightX} y={textY} textAnchor="middle" fontSize={13} fontFamily="ui-monospace,monospace" fill="rgba(255,255,255,0.75)">
          {onlyB}
        </text>

        {/* Labels */}
        <text x={cx1 - 4} y={H - 4} textAnchor="middle" fontSize={9} fill={subA.color} fillOpacity={0.85}>
          {truncate(subA.name)}
        </text>
        <text x={cx2 + 4} y={H - 4} textAnchor="middle" fontSize={9} fill={subB.color} fillOpacity={0.85}>
          {truncate(subB.name)}
        </text>
      </svg>
    </div>
  )
}

export default function CooccurrenceChart({
  logs,
  substances,
  activeSubstanceIds,
}: CooccurrenceChartProps) {
  const pairs = useMemo<Pair[]>(() => {
    const active = substances.filter((s) => activeSubstanceIds.has(s.id))
    if (active.length < 2) return []

    // Build a Set of days used per substance
    const daysBySubstance: Record<string, Set<string>> = {}
    for (const s of active) {
      daysBySubstance[s.id] = new Set()
    }
    for (const log of logs) {
      if (activeSubstanceIds.has(log.substance_id)) {
        daysBySubstance[log.substance_id].add(format(parseISO(log.logged_at), 'yyyy-MM-dd'))
      }
    }

    const result: Pair[] = []
    for (let i = 0; i < active.length; i++) {
      for (let j = i + 1; j < active.length; j++) {
        const A = active[i]
        const B = active[j]
        const daysA = daysBySubstance[A.id]
        const daysB = daysBySubstance[B.id]

        let both = 0
        let onlyA = 0
        for (const day of Array.from(daysA)) {
          if (daysB.has(day)) both++
          else onlyA++
        }
        const onlyB = daysB.size - both

        if (both > 0) {
          result.push({ subA: A, subB: B, onlyA, onlyB, both })
        }
      }
    }

    return result.sort((a, b) => b.both - a.both).slice(0, 12)
  }, [logs, substances, activeSubstanceIds])

  if (activeSubstanceIds.size < 2) {
    return (
      <p className="text-sm text-white/30">Select at least 2 substances to see co-occurrence.</p>
    )
  }

  if (pairs.length === 0) {
    return (
      <p className="text-sm text-white/30">No substances used on the same day.</p>
    )
  }

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6 gap-y-6 gap-x-4">
      {pairs.map((pair) => (
        <VennPair key={`${pair.subA.id}-${pair.subB.id}`} pair={pair} />
      ))}
    </div>
  )
}
