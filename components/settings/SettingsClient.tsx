'use client'

import { useRef, useState } from 'react'
import { format } from 'date-fns'
import { useStore } from '@/lib/store'
import { downloadText, toBackupJson, toCsv } from '@/lib/data/export'
import Card from '@/components/ui/Card'
import PasswordField, { passwordProblem } from '@/components/auth/PasswordField'
import TokenField from '@/components/auth/TokenField'

function errorText(err: unknown) {
  if (err instanceof Error && err.name === 'WrongPasswordError') return 'Current password is wrong.'
  return err instanceof Error ? err.message : 'Something went wrong'
}

function Note({ kind, children }: { kind: 'ok' | 'err'; children: React.ReactNode }) {
  return (
    <p
      role={kind === 'err' ? 'alert' : 'status'}
      className={`text-sm rounded-lg px-3 py-2 border ${
        kind === 'ok' ? 'text-green-400 bg-green-400/10 border-green-400/20' : 'text-red-400 bg-red-400/10 border-red-400/20'
      }`}
    >
      {children}
    </p>
  )
}

const buttonCls =
  'px-4 py-2 text-sm font-medium rounded-lg border border-white/15 text-white bg-white/5 hover:bg-white/10 disabled:opacity-40 disabled:cursor-not-allowed transition-colors'

// ── Security ─────────────────────────────────────────────────────────────────

function ChangePassword() {
  const { changePassword } = useStore()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setMsg(null)
    const problem = passwordProblem(next)
    if (problem) return setMsg({ kind: 'err', text: problem })
    if (next !== confirm) return setMsg({ kind: 'err', text: 'The new passwords do not match.' })
    setBusy(true)
    try {
      await changePassword(current, next)
      setCurrent('')
      setNext('')
      setConfirm('')
      setMsg({ kind: 'ok', text: 'Password changed. Other devices will ask for the new password next time they unlock.' })
    } catch (err) {
      setMsg({ kind: 'err', text: errorText(err) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <p className="text-sm font-medium text-white">Change password</p>
      <PasswordField id="cur" label="Current password" value={current} onChange={setCurrent} autoComplete="current-password" />
      <PasswordField id="new" label="New password" value={next} onChange={setNext} autoComplete="new-password" />
      <PasswordField id="new2" label="Repeat new password" value={confirm} onChange={setConfirm} autoComplete="new-password" />
      <p className="text-xs text-amber-300/70">There is no reset. A forgotten password means the data cannot be recovered.</p>
      {msg && <Note kind={msg.kind}>{msg.text}</Note>}
      <button type="submit" disabled={busy || !current || !next} className={buttonCls}>
        {busy ? 'Re-encrypting…' : 'Change password'}
      </button>
    </form>
  )
}

function ReplaceToken() {
  const { replaceToken } = useStore()
  const [token, setToken] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setMsg(null)
    try {
      await replaceToken(token)
      setToken('')
      setMsg({ kind: 'ok', text: 'Token replaced on this device.' })
    } catch (err) {
      setMsg({ kind: 'err', text: errorText(err) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <p className="text-sm font-medium text-white">Replace access token</p>
      <p className="text-xs text-white/40">Use this when your token expires. Each device stores its own copy.</p>
      <TokenField value={token} onChange={setToken} />
      {msg && <Note kind={msg.kind}>{msg.text}</Note>}
      <button type="submit" disabled={busy || !token.trim()} className={buttonCls}>
        {busy ? 'Checking…' : 'Save token'}
      </button>
    </form>
  )
}

function SecurityCard() {
  const { lock, forgetDevice, autoLockMinutes, setAutoLockMinutes, repo, hasUnsaved } = useStore()
  const [confirmForget, setConfirmForget] = useState(false)

  return (
    <Card>
      <h2 className="text-sm font-medium text-white mb-1">Security</h2>
      <p className="text-xs text-white/40 mb-5">{repo ? `Data in ${repo.owner}/${repo.repo}` : null}</p>

      <div className="space-y-6">
        <div className="flex flex-wrap items-end gap-4">
          <button onClick={lock} className={buttonCls}>Lock now</button>
          <div>
            <label htmlFor="autolock" className="field-label">Auto-lock after</label>
            <select
              id="autolock"
              value={autoLockMinutes}
              onChange={(e) => setAutoLockMinutes(Number(e.target.value))}
              className="field-input mt-1.5"
              style={{ colorScheme: 'dark' }}
            >
              {[1, 5, 10, 15, 30, 60].map((m) => (
                <option key={m} value={m}>{m} minute{m === 1 ? '' : 's'} of inactivity</option>
              ))}
            </select>
          </div>
        </div>

        <div className="border-t border-white/[0.07] pt-5"><ChangePassword /></div>
        <div className="border-t border-white/[0.07] pt-5"><ReplaceToken /></div>

        <div className="border-t border-white/[0.07] pt-5 space-y-3">
          <p className="text-sm font-medium text-white">Forget this device</p>
          <p className="text-xs text-white/40">
            Removes the encrypted token and settings from this browser. Your data on GitHub is not touched.
          </p>
          {hasUnsaved && <Note kind="err">This device has changes that are not saved to GitHub yet. Forgetting it will lose them.</Note>}
          {confirmForget ? (
            <div className="flex gap-3">
              <button onClick={forgetDevice} className="px-4 py-2 text-sm font-medium rounded-lg border border-red-500/30 text-red-400 bg-red-500/10 hover:bg-red-500/20">
                Yes, forget this device
              </button>
              <button onClick={() => setConfirmForget(false)} className="text-sm text-white/40 px-3">Cancel</button>
            </div>
          ) : (
            <button onClick={() => setConfirmForget(true)} className={buttonCls}>Forget this device…</button>
          )}
        </div>
      </div>
    </Card>
  )
}

// ── Backups ──────────────────────────────────────────────────────────────────

function BackupCard() {
  const { data, restoreBackup } = useStore()
  const fileRef = useRef<HTMLInputElement>(null)
  const [revive, setRevive] = useState(false)
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)
  const stamp = format(new Date(), 'yyyy-MM-dd')

  function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setMsg(null)
    file
      .text()
      .then((text) => {
        const r = restoreBackup(JSON.parse(text), revive)
        setMsg({ kind: 'ok', text: `Merged ${r.logs} logs and ${r.substances} substances from the backup. Nothing existing was removed.` })
      })
      .catch((err) => setMsg({ kind: 'err', text: `Could not restore: ${errorText(err)}` }))
  }

  return (
    <Card>
      <h2 className="text-sm font-medium text-white mb-1">Backups</h2>
      <p className="text-xs text-white/40 mb-5">
        Exports are <span className="text-amber-300/80">not encrypted</span>. Keep them somewhere safe.
      </p>
      <div className="flex flex-wrap gap-3">
        <button disabled={!data} onClick={() => data && downloadText(`substrata-backup-${stamp}.json`, toBackupJson(data), 'application/json')} className={buttonCls}>
          Export JSON
        </button>
        <button disabled={!data} onClick={() => data && downloadText(`substrata-logs-${stamp}.csv`, toCsv(data), 'text/csv')} className={buttonCls}>
          Export CSV
        </button>
      </div>

      <div className="border-t border-white/[0.07] mt-5 pt-5 space-y-3">
        <p className="text-sm font-medium text-white">Restore from JSON backup</p>
        <p className="text-xs text-white/40">
          The backup is merged into your current data by entry ID. Newer edits win; nothing that exists now is removed.
        </p>
        <label className="flex items-center gap-2 text-xs text-white/60">
          <input type="checkbox" checked={revive} onChange={(e) => setRevive(e.target.checked)} className="accent-white" />
          Also bring back entries deleted since this backup was made
        </label>
        <input ref={fileRef} type="file" accept=".json,application/json" className="hidden" onChange={onFile} />
        <button onClick={() => fileRef.current?.click()} className={buttonCls}>Choose backup file…</button>
        {msg && <Note kind={msg.kind}>{msg.text}</Note>}
      </div>
    </Card>
  )
}

// ── Danger zone ──────────────────────────────────────────────────────────────

function DangerCard() {
  const { deleteAllLogs } = useStore()
  const [confirmText, setConfirmText] = useState('')
  const [done, setDone] = useState(false)
  const confirmed = confirmText.trim().toUpperCase() === 'DELETE'

  return (
    <Card className="border-red-500/20">
      <h2 className="text-sm font-medium text-white mb-1">Danger zone</h2>
      <p className="text-xs text-white/40 mb-5">Export a backup first. Deletions sync to all devices.</p>
      <div className="border border-red-500/15 rounded-xl p-4 space-y-4">
        <div>
          <p className="text-sm font-medium text-red-400">Delete all log entries</p>
          <p className="text-xs text-white/40 mt-0.5">Removes every log entry. Substances are kept.</p>
        </div>
        {done ? (
          <Note kind="ok">All log entries deleted.</Note>
        ) : (
          <>
            <div>
              <label className="block text-xs text-white/50 mb-1.5">
                Type <span className="font-mono text-red-400">DELETE</span> to confirm
              </label>
              <input type="text" value={confirmText} onChange={(e) => setConfirmText(e.target.value)} placeholder="DELETE" className="field-input max-w-[200px]" autoComplete="off" />
            </div>
            <button
              onClick={() => {
                if (!confirmed) return
                deleteAllLogs()
                setDone(true)
                setConfirmText('')
              }}
              disabled={!confirmed}
              className="px-4 py-2 text-sm font-medium rounded-lg border border-red-500/30 text-red-400 bg-red-500/10 hover:bg-red-500/20 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
            >
              Delete all logs
            </button>
          </>
        )}
      </div>
    </Card>
  )
}

export default function SettingsClient() {
  return (
    <div className="space-y-4">
      <SecurityCard />
      <BackupCard />
      <DangerCard />
    </div>
  )
}
