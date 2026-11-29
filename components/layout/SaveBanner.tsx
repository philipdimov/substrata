'use client'

import { useStore } from '@/lib/store'

/** Persistent error banner when a save fails. Unsaved entries stay on screen and on this device. */
export default function SaveBanner() {
  const { saveStatus, retrySave, unsavedIds } = useStore()
  if (saveStatus.kind !== 'error') return null
  const n = unsavedIds.size
  return (
    <div className="bg-red-500/10 border-b border-red-500/20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
        <p className="text-sm text-red-300 flex-1">
          <span className="font-medium">Changes not saved to GitHub.</span> {saveStatus.message}{' '}
          {n > 0 && <span className="text-red-300/70">{n} unsaved {n === 1 ? 'entry is' : 'entries are'} kept on this device.</span>}
        </p>
        <button onClick={retrySave} className="self-start sm:self-auto text-sm font-medium text-white bg-red-500/20 hover:bg-red-500/30 border border-red-500/30 rounded-lg px-4 py-1.5">
          Retry
        </button>
      </div>
    </div>
  )
}
