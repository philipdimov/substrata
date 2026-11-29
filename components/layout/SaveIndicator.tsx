'use client'

import { useStore } from '@/lib/store'

export default function SaveIndicator() {
  const { saveStatus, hasUnsaved } = useStore()
  let text = ''
  let cls = 'text-white/35'
  if (saveStatus.kind === 'saving') text = 'Saving…'
  else if (saveStatus.kind === 'error') {
    text = 'Not saved'
    cls = 'text-red-400'
  } else if (hasUnsaved) text = 'Unsaved'
  else if (saveStatus.kind === 'saved') {
    text = 'Saved'
    cls = 'text-green-400/80'
  }
  if (!text) return null
  return (
    <span className={`text-xs ${cls}`} role="status" aria-live="polite">
      {saveStatus.kind === 'saving' && <span className="inline-block w-1.5 h-1.5 rounded-full bg-white/40 animate-pulse mr-1.5 align-middle" />}
      {text}
    </span>
  )
}
