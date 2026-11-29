'use client'

import { useState } from 'react'
import { useStore, type SetupProbe } from '@/lib/store'
import AuthCard, { ErrorText, PrimaryButton, errorMessage } from './AuthCard'
import PasswordField, { passwordProblem } from './PasswordField'
import TokenField from './TokenField'

export default function SetupScreen() {
  const { probeSetup, completeSetup } = useStore()
  const [token, setToken] = useState('')
  const [owner, setOwner] = useState('')
  const [repo, setRepo] = useState('substrata-data')
  const [probe, setProbe] = useState<SetupProbe | null>(null)
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function connect(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      setProbe(await probeSetup(token, owner, repo))
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  async function finish(e: React.FormEvent) {
    e.preventDefault()
    if (!probe) return
    setError(null)
    if (!probe.exists) {
      const problem = passwordProblem(password)
      if (problem) return setError(problem)
      if (password !== confirm) return setError('The passwords do not match.')
    }
    setBusy(true)
    try {
      await completeSetup(token, { owner: probe.owner, repo: probe.repo }, password, probe.exists)
      setToken('')
      setPassword('')
      setConfirm('')
    } catch (err) {
      setError(
        err instanceof Error && err.name === 'WrongPasswordError'
          ? 'That password does not decrypt the existing data. Nothing was changed — try again.'
          : errorMessage(err)
      )
    } finally {
      setBusy(false)
    }
  }

  if (!probe) {
    return (
      <AuthCard title="Set up this device" subtitle="Connect to the private GitHub repository that holds your encrypted data.">
        <form onSubmit={connect} className="space-y-4">
          <TokenField value={token} onChange={setToken} />
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="owner" className="field-label">Owner</label>
              <input id="owner" value={owner} onChange={(e) => setOwner(e.target.value)} placeholder="auto" className="field-input mt-1.5" autoCapitalize="off" autoCorrect="off" spellCheck={false} />
            </div>
            <div>
              <label htmlFor="repo" className="field-label">Repository</label>
              <input id="repo" required value={repo} onChange={(e) => setRepo(e.target.value)} className="field-input mt-1.5" autoCapitalize="off" autoCorrect="off" spellCheck={false} />
            </div>
          </div>
          <p className="text-xs text-white/35">Leave owner blank to use the account the token belongs to.</p>
          <ErrorText>{error}</ErrorText>
          <PrimaryButton type="submit" disabled={busy || !token.trim() || !repo.trim()}>
            {busy ? 'Checking…' : 'Connect'}
          </PrimaryButton>
        </form>
      </AuthCard>
    )
  }

  return (
    <AuthCard
      title={probe.exists ? 'Unlock your existing data' : 'Choose a password'}
      subtitle={
        probe.exists
          ? `Found encrypted data in ${probe.owner}/${probe.repo}. Enter the password you chose on your first device.`
          : `${probe.owner}/${probe.repo} has no data yet. Your data will be encrypted with this password.`
      }
    >
      <form onSubmit={finish} className="space-y-4">
        <PasswordField id="pw" label="Password" value={password} onChange={setPassword} autoComplete={probe.exists ? 'current-password' : 'new-password'} autoFocus />
        {!probe.exists && (
          <>
            <PasswordField id="pw2" label="Repeat password" value={confirm} onChange={setConfirm} autoComplete="new-password" />
            <p className="text-xs text-amber-300/80 bg-amber-300/5 border border-amber-300/15 rounded-lg px-3 py-2">
              There is no password reset. If you forget it, your data cannot be recovered by anyone. Store it in a password manager.
            </p>
          </>
        )}
        <ErrorText>{error}</ErrorText>
        <PrimaryButton type="submit" disabled={busy || !password}>
          {busy ? 'Working… (this takes a moment)' : probe.exists ? 'Unlock' : 'Create encrypted data'}
        </PrimaryButton>
        <button type="button" onClick={() => { setProbe(null); setError(null) }} className="w-full text-sm text-white/40 hover:text-white/70 py-1">
          Back
        </button>
      </form>
    </AuthCard>
  )
}
