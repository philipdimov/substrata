'use client'

import SubstanceManager from '@/components/substances/SubstanceManager'

export default function SubstancesPage() {
  return (
    <div className="max-w-2xl mx-auto">
      <div className="mb-8">
        <h1 className="text-xl font-semibold text-white">Substances</h1>
        <p className="text-white/40 text-sm mt-1">Manage the substances you track</p>
      </div>
      <SubstanceManager />
    </div>
  )
}
