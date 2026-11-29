'use client'

import { useState } from 'react'
import { useStore } from '@/lib/store'
import { hasPending } from '@/lib/device'
import AuthCard, { ErrorText, PrimaryButton, errorMessage } from './AuthCard'
import PasswordField from './PasswordField'

export default function UnlockScreen() {
  const { unlock, forgetDevice, repo } = useStore()
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirmForget, setConfirmForget] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await unlock(password)
      setPassword('')
    } catch (err) {
      setError(err instanceof Error && err.name === 'WrongPasswordError' ? 'Wrong password.' : errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const pending = typeof window !== 'undefined' && hasPending()

  return (
    <AuthCard title="Locked" subtitle={repo ? `Data in ${repo.owner}/${repo.repo}` : undefined}>
      <form onSubmit={submit} className="space-y-4">
        <PasswordField id="pw" label="Password" value={password} onChange={setPassword} autoComplete="current-password" autoFocus />
        {pending && (
          <p className="text-xs text-amber-300/80">This device has unsaved changes. They will be saved after you unlock.</p>
        )}
        <ErrorText>{error}</ErrorText>
        <PrimaryButton type="submit" disabled={busy || !password}>
          {busy ? 'Unlocking…' : 'Unlock'}
        </PrimaryButton>
      </form>
      <div className="mt-6 pt-4 border-t border-white/[0.07] text-center">
        {confirmForget ? (
          <div className="space-y-2">
            <p className="text-xs text-white/50">
              Removes the stored token{pending ? ' and the unsaved changes' : ''} from this device. Data on GitHub is not touched.
            </p>
            <div className="flex justify-center gap-3">
              <button onClick={forgetDevice} className="text-xs text-red-400 hover:text-red-300 px-2 py-1">Forget this device</button>
              <button onClick={() => setConfirmForget(false)} className="text-xs text-white/40 px-2 py-1">Cancel</button>
            </div>
          </div>
        ) : (
          <button onClick={() => setConfirmForget(true)} className="text-xs text-white/30 hover:text-white/60">
            Forget this device
          </button>
        )}
      </div>
    </AuthCard>
  )
}
