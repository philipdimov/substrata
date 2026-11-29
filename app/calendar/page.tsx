'use client'

import CalendarView from '@/components/calendar/CalendarView'

export default function CalendarPage() {
  return (
    <div>
      <div className="mb-6">
        <h1 className="text-xl font-semibold text-white">Calendar</h1>
        <p className="text-white/40 text-sm mt-1">Browse and edit your logs by date</p>
      </div>
      <CalendarView />
    </div>
  )
}
