'use client'

import { useState } from 'react'
import { useStore } from '@/lib/store'
import AuthCard, { ErrorText, PrimaryButton, errorMessage } from './AuthCard'
import PasswordField from './PasswordField'
import TokenField from './TokenField'

export function NeedsTokenScreen({ reason }: { reason: string }) {
  const { replaceToken, lock } = useStore()
  const [token, setToken] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await replaceToken(token)
      setToken('')
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthCard title="Replace access token" subtitle={reason}>
      <form onSubmit={submit} className="space-y-4">
        <TokenField value={token} onChange={setToken} />
        <p className="text-xs text-white/40">Create a new one on GitHub (Settings → Developer settings → Fine-grained tokens). You will unlock again afterwards.</p>
        <ErrorText>{error}</ErrorText>
        <PrimaryButton type="submit" disabled={busy || !token.trim()}>{busy ? 'Checking…' : 'Save new token'}</PrimaryButton>
        <button type="button" onClick={lock} className="w-full text-sm text-white/40 hover:text-white/70 py-1">Lock</button>
      </form>
    </AuthCard>
  )
}

export function NeedsNewPasswordScreen() {
  const { provideNewPassword, lock } = useStore()
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await provideNewPassword(password)
      setPassword('')
    } catch (err) {
      setError(err instanceof Error && err.name === 'WrongPasswordError' ? 'That password does not decrypt the data either.' : errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthCard title="Password changed" subtitle="Your data was re-encrypted with a new password on another device. Enter the new password.">
      <form onSubmit={submit} className="space-y-4">
        <PasswordField id="pw" label="New password" value={password} onChange={setPassword} autoComplete="current-password" autoFocus />
        <ErrorText>{error}</ErrorText>
        <PrimaryButton type="submit" disabled={busy || !password}>{busy ? 'Unlocking…' : 'Unlock'}</PrimaryButton>
        <button type="button" onClick={lock} className="w-full text-sm text-white/40 hover:text-white/70 py-1">Lock</button>
      </form>
    </AuthCard>
  )
}
