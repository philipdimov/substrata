'use client'

import ImportClient from '@/components/import/ImportClient'

export default function ImportPage() {
  return (
    <div className="max-w-3xl mx-auto">
      <div className="mb-8">
        <h1 className="text-xl font-semibold text-white">Import CSV</h1>
        <p className="text-white/40 text-sm mt-1">Import habit data from Streaks or any CSV export</p>
      </div>
      <ImportClient />
    </div>
  )
}
