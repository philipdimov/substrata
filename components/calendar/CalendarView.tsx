'use client'

import { useMemo, useState } from 'react'
import { format, parseISO } from 'date-fns'
import type { Substance, LogWithSubstance } from '@/lib/types'
import { useStore } from '@/lib/store'
import { getCalendarDays, isCurrentMonth, formatMonthYear } from '@/lib/utils'
import Badge from '@/components/ui/Badge'
import DayModal from '@/components/calendar/DayModal'

const DAY_HEADERS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

export default function CalendarView() {
  const { substances, usedUnits, logs: allLogs, unsavedIds } = useStore()
  const now = new Date()
  const [year, setYear] = useState(now.getFullYear())
  const [month, setMonth] = useState(now.getMonth() + 1) // 1-indexed
  const [hidden, setHidden] = useState<Set<string>>(new Set())
  const activeSubstanceIds = useMemo(
    () => new Set(substances.filter((s) => !hidden.has(s.id)).map((s) => s.id)),
    [substances, hidden]
  )
  const [selectedDay, setSelectedDay] = useState<Date | null>(null)

  const logs: LogWithSubstance[] = useMemo(() => {
    const start = new Date(year, month - 1, 1).toISOString()
    const end = new Date(year, month, 1).toISOString()
    return allLogs.filter((l) => {
      const iso = new Date(l.logged_at).toISOString()
      return iso >= start && iso < end
    })
  }, [allLogs, year, month])

  function navigate(dir: -1 | 1) {
    let m = month + dir
    let y = year
    if (m < 1) { m = 12; y-- }
    if (m > 12) { m = 1; y++ }
    setMonth(m)
    setYear(y)
  }

  function toggleSubstance(id: string) {
    setHidden((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else if (activeSubstanceIds.size > 1) next.add(id)
      return next
    })
  }

  const calendarDays = getCalendarDays(year, month)

  // Build a map: dateStr → logs for that day (filtered by active substances)
  const logsByDay: Record<string, LogWithSubstance[]> = {}
  for (const log of logs) {
    if (!activeSubstanceIds.has(log.substance_id)) continue
    const key = format(parseISO(log.logged_at), 'yyyy-MM-dd')
    if (!logsByDay[key]) logsByDay[key] = []
    logsByDay[key].push(log)
  }

  // All logs for selected day (unfiltered for modal)
  const selectedDayLogs = selectedDay
    ? logs.filter((l) => format(parseISO(l.logged_at), 'yyyy-MM-dd') === format(selectedDay, 'yyyy-MM-dd'))
    : []

  const todayStr = format(now, 'yyyy-MM-dd')

  return (
    <div className="space-y-5">
      {/* Substance filter */}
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

      {/* Calendar card */}
      <div className="bg-surface border border-white/[0.08] rounded-2xl overflow-hidden">
        {/* Month header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.07]">
          <button
            onClick={() => navigate(-1)}
            className="w-8 h-8 flex items-center justify-center rounded-lg text-white/50 hover:text-white hover:bg-white/8 transition-colors"
          >
            ‹
          </button>
          <h2 className="text-base font-medium text-white">
            {formatMonthYear(year, month)}
          </h2>
          <button
            onClick={() => navigate(1)}
            className="w-8 h-8 flex items-center justify-center rounded-lg text-white/50 hover:text-white hover:bg-white/8 transition-colors"
          >
            ›
          </button>
        </div>

        {/* Day headers */}
        <div className="grid grid-cols-7 border-b border-white/[0.07]">
          {DAY_HEADERS.map((d) => (
            <div key={d} className="text-center text-xs font-medium text-white/30 py-2.5 uppercase tracking-wider">
              {d}
            </div>
          ))}
        </div>

        {/* Day grid */}
        <div className="grid grid-cols-7">
          {calendarDays.map((day, i) => {
            const dayStr = format(day, 'yyyy-MM-dd')
            const inMonth = isCurrentMonth(day, year, month)
            const dayLogs = logsByDay[dayStr] ?? []
            const isToday = dayStr === todayStr
            const isSelected = selectedDay ? format(selectedDay, 'yyyy-MM-dd') === dayStr : false

            // Get unique substances for dots (up to 4)
            const substancesForDay = Array.from(
              new Set(dayLogs.map((l) => l.substance_id))
            )
              .map((id) => substances.find((s) => s.id === id))
              .filter(Boolean) as Substance[]

            return (
              <button
                key={i}
                onClick={() => setSelectedDay(isSelected ? null : day)}
                className={`
                  min-h-[60px] sm:min-h-[80px] p-1.5 sm:p-2 text-left border-b border-r border-white/[0.05]
                  transition-colors relative
                  ${inMonth ? '' : 'opacity-25'}
                  ${isSelected ? 'bg-white/8' : 'hover:bg-white/[0.04]'}
                `}
              >
                {/* Day number */}
                <span
                  className={`
                    inline-flex items-center justify-center w-6 h-6 text-xs font-medium rounded-full mb-1
                    ${isToday ? 'bg-white text-black' : 'text-white/70'}
                  `}
                >
                  {format(day, 'd')}
                </span>

                {/* Substance dots */}
                {substancesForDay.length > 0 && (
                  <div className="flex flex-wrap gap-0.5">
                    {substancesForDay.slice(0, 4).map((s) => (
                      <span
                        key={s.id}
                        className="w-1.5 h-1.5 rounded-full"
                        style={{ backgroundColor: s.color }}
                      />
                    ))}
                    {substancesForDay.length > 4 && (
                      <span className="text-white/30 text-[9px] leading-none">+{substancesForDay.length - 4}</span>
                    )}
                  </div>
                )}
              </button>
            )
          })}
        </div>
      </div>

      {/* Day modal / panel */}
      {selectedDay && (
        <DayModal
          day={selectedDay}
          logs={selectedDayLogs}
          substances={substances}
          usedUnits={usedUnits}
          unsavedIds={unsavedIds}
          onClose={() => setSelectedDay(null)}
        />
      )}
    </div>
  )
}
