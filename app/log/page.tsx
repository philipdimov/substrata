'use client'

import { Suspense } from 'react'
import LogForm from '@/components/logs/LogForm'

export default function LogPage() {
  return (
    <div className="max-w-xl mx-auto">
      <div className="mb-8">
        <h1 className="text-xl font-semibold text-white">Log entry</h1>
        <p className="text-white/40 text-sm mt-1">Record a new consumption event</p>
      </div>
      <Suspense>
        <LogForm />
      </Suspense>
    </div>
  )
}
