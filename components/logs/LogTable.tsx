'use client'

import Link from 'next/link'
import type { LogWithSubstance } from '@/lib/types'
import LogRow from './LogRow'

interface LogTableProps {
  logs: LogWithSubstance[]
}

export default function LogTable({ logs }: LogTableProps) {
  if (logs.length === 0) {
    return (
      <div className="border border-white/[0.07] rounded-xl p-8 text-center text-white/30 text-sm">
        No logs yet. <Link href="/log" className="text-white/50 underline underline-offset-2">Add your first entry.</Link>
      </div>
    )
  }

  return (
    <div className="border border-white/[0.07] rounded-xl overflow-hidden">
      {/* Table header */}
      <div className="hidden sm:grid grid-cols-[1.5fr_1fr_0.7fr_0.7fr_1.5fr_0.8fr_40px] gap-4 px-4 py-2.5 border-b border-white/[0.07] bg-white/[0.02]">
        {['Date & time', 'Substance', 'Dose', 'Rating', 'Notes', 'Location', ''].map((h) => (
          <span key={h} className="text-[11px] uppercase tracking-wider text-white/30 font-medium">
            {h}
          </span>
        ))}
      </div>

      {/* Rows */}
      <div className="divide-y divide-white/[0.05]">
        {logs.map((log) => (
          <LogRow key={log.id} log={log} />
        ))}
      </div>
    </div>
  )
}
