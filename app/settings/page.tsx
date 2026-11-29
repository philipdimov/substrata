'use client'

import SettingsClient from '@/components/settings/SettingsClient'

export default function SettingsPage() {
  return (
    <div className="max-w-xl mx-auto">
      <div className="mb-8">
        <h1 className="text-xl font-semibold text-white">Settings</h1>
        <p className="text-white/40 text-sm mt-1">Security, backups and data</p>
      </div>
      <SettingsClient />
    </div>
  )
}
