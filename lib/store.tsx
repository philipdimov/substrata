'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { DataFile, ImportRow, LogInput, LogWithSubstance, Substance } from './types'
import { deriveKey, deriveKeyFor, KeyMismatchError, WrongPasswordError, type DerivedKey } from './crypto'
import { GitHubClient, GitHubError, type RepoRef } from './github'
import * as device from './device'
import { createEmptyData, joinLogs, parseDataFile, sortedSubstances } from './data/schema'
import { mergeData } from './data/merge'
import * as ops from './data/ops'
import { loadRemote, peekRemote, saveWithRetry } from './data/sync'

// ── public types ─────────────────────────────────────────────────────────────

export type Phase =
  | { kind: 'loading' }
  | { kind: 'setup' }
  | { kind: 'locked' }
  /** Device unlocked, but the stored token no longer works. */
  | { kind: 'needs-token'; reason: string }
  /** Device unlocked, but the data file uses a password changed on another device. */
  | { kind: 'needs-new-password' }
  | { kind: 'ready' }

export type SaveStatus =
  | { kind: 'idle' }
  | { kind: 'saving' }
  | { kind: 'saved'; at: number }
  | { kind: 'error'; message: string }

export interface SetupProbe {
  owner: string
  repo: string
  /** Whether the data file already exists in the repository. */
  exists: boolean
}

interface Ctx {
  phase: Phase
  saveStatus: SaveStatus
  unsavedIds: Set<string>
  hasUnsaved: boolean
  data: DataFile | null
  substances: Substance[]
  logs: LogWithSubstance[]
  usedUnits: string[]
  repo: RepoRef | null
  autoLockMinutes: number

  probeSetup(token: string, owner: string, repo: string): Promise<SetupProbe>
  completeSetup(token: string, ref: RepoRef, password: string, expectExisting: boolean): Promise<void>
  unlock(password: string): Promise<void>
  provideNewPassword(password: string): Promise<void>
  lock(): void
  replaceToken(token: string): Promise<void>
  changePassword(current: string, next: string): Promise<void>
  forgetDevice(): void
  setAutoLockMinutes(m: number): void
  retrySave(): void

  addLog(input: LogInput): void
  updateLog(id: string, input: Partial<LogInput>): void
  deleteLog(id: string): void
  deleteAllLogs(): void
  addSubstance(input: { name: string; color: string }): Substance
  updateSubstance(id: string, input: { name?: string; color?: string }): void
  importRows(rows: ImportRow[]): { imported: number; skipped: number }
  restoreBackup(raw: unknown, reviveDeleted: boolean): { logs: number; substances: number }
}

const StoreContext = createContext<Ctx | null>(null)

export function useStore(): Ctx {
  const ctx = useContext(StoreContext)
  if (!ctx) throw new Error('useStore must be used inside <StoreProvider>')
  return ctx
}

/** Convenience for pages that only render once data is loaded. */
export function useData() {
  const s = useStore()
  if (!s.data) throw new Error('Data not loaded')
  return s
}

function message(err: unknown): string {
  if (err instanceof Error) return err.message
  return 'Something went wrong'
}

// ── provider ─────────────────────────────────────────────────────────────────

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [phase, setPhase] = useState<Phase>({ kind: 'loading' })
  const [data, setDataState] = useState<DataFile | null>(null)
  const [saveStatus, setSaveStatus] = useState<SaveStatus>({ kind: 'idle' })
  const [unsavedIds, setUnsavedIds] = useState<Set<string>>(new Set())
  const [hasUnsaved, setHasUnsaved] = useState(false)
  const [repo, setRepo] = useState<RepoRef | null>(null)
  const [autoLockMinutes, setAutoLockState] = useState(10)

  // Secrets live only in these refs (memory), never in React state or storage.
  const dataKey = useRef<DerivedKey | null>(null)
  const deviceKey = useRef<DerivedKey | null>(null)
  const client = useRef<GitHubClient | null>(null)

  const dataRef = useRef<DataFile | null>(null)
  const sha = useRef<string | null>(null)
  const version = useRef(0) // bumps on every local change
  const savedVersion = useRef(0)
  const unsavedRef = useRef<Set<string>>(new Set())
  const saving = useRef<Promise<void> | null>(null)
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pendingWrite = useRef<Promise<void>>(Promise.resolve())

  const setData = useCallback((d: DataFile | null) => {
    dataRef.current = d
    setDataState(d)
  }, [])

  // Initial phase from device storage.
  useEffect(() => {
    const prefs = device.loadPrefs()
    setAutoLockState(prefs.autoLockMinutes)
    const rec = device.loadDevice()
    setRepo(rec?.repo ?? null)
    setPhase(rec ? { kind: 'locked' } : { kind: 'setup' })
  }, [])

  const clearSecrets = useCallback(() => {
    if (saveTimer.current) clearTimeout(saveTimer.current)
    saveTimer.current = null
    dataKey.current = null
    deviceKey.current = null
    client.current = null
    sha.current = null
    unsavedRef.current = new Set()
    setUnsavedIds(new Set())
    setData(null)
    setSaveStatus({ kind: 'idle' })
  }, [setData])

  // ── saving ────────────────────────────────────────────────────────────────

  const saveChain = useRef<Promise<void>>(Promise.resolve())

  /** Queues a save; saves never run concurrently. */
  const runSave = useCallback((): Promise<void> => {
    const next = saveChain.current.then(() => doSaveRef.current())
    saveChain.current = next.catch(() => {})
    return next
  }, [])

  const doSaveRef = useRef<() => Promise<void>>(async () => {})
  doSaveRef.current = async (): Promise<void> => {
    const c = client.current
    const dk = dataKey.current
    const local = dataRef.current
    if (!c || !dk || !local) return
    if (version.current === savedVersion.current) return

    const startVersion = version.current
    const idsAtStart = new Set(unsavedRef.current)
    setSaveStatus({ kind: 'saving' })

    const p = (async () => {
      try {
        const result = await saveWithRetry(c, dk, local, sha.current)
        if (dataKey.current !== dk) {
          // Locked meanwhile. The write succeeded, so the device copy is no longer needed.
          if (version.current === startVersion) device.clearPending()
          return
        }
        sha.current = result.sha
        savedVersion.current = startVersion
        // Fold in anything other devices added, keeping edits made during the save.
        const current = dataRef.current ?? result.data
        setData(version.current === startVersion ? result.data : mergeData(current, result.data))
        for (const id of Array.from(idsAtStart)) unsavedRef.current.delete(id)
        setUnsavedIds(new Set(unsavedRef.current))
        if (version.current === startVersion) {
          await pendingWrite.current
          device.clearPending()
          setHasUnsaved(false)
          setSaveStatus({ kind: 'saved', at: Date.now() })
        } else {
          scheduleSaveRef.current()
        }
      } catch (err) {
        if (dataKey.current !== dk) return
        let msg = message(err)
        if (err instanceof KeyMismatchError || err instanceof WrongPasswordError) {
          msg = 'The password was changed on another device. Lock and unlock with the new password — your unsaved entries are kept on this device.'
        }
        setSaveStatus({ kind: 'error', message: msg })
      }
    })()
    saving.current = p
    try {
      await p
    } finally {
      saving.current = null
    }
  }

  const scheduleSaveRef = useRef<() => void>(() => {})
  scheduleSaveRef.current = () => {
    if (saveTimer.current) clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(() => {
      saveTimer.current = null
      void runSave()
    }, 700)
  }

  /** Applies a local change, stores an encrypted copy on the device, and schedules a save. */
  const mutate = useCallback(
    (fn: (d: DataFile) => DataFile, touchedIds: string[] = []) => {
      const current = dataRef.current
      if (!current) throw new Error('Locked')
      const next = fn(current)
      version.current++
      setData(next)
      for (const id of touchedIds) unsavedRef.current.add(id)
      setUnsavedIds(new Set(unsavedRef.current))
      setHasUnsaved(true)
      const dk = deviceKey.current
      if (dk) {
        pendingWrite.current = pendingWrite.current
          .then(() => device.savePending(dk, next))
          .catch(() => setSaveStatus({ kind: 'error', message: 'Could not store a backup copy on this device (storage full?).' }))
      }
      scheduleSaveRef.current()
    },
    [setData]
  )

  // Retry automatically when the connection comes back.
  useEffect(() => {
    const onOnline = () => {
      if (version.current !== savedVersion.current) void runSave()
    }
    window.addEventListener('online', onOnline)
    return () => window.removeEventListener('online', onOnline)
  }, [runSave])

  // Warn before closing the tab with an unsaved change.
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (version.current !== savedVersion.current) {
        e.preventDefault()
        e.returnValue = ''
      }
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [])

  // ── loading data after unlock ─────────────────────────────────────────────

  /** Loads remote data with `dk`, merges any pending local copy, and enters the ready phase. */
  const enterReady = useCallback(
    async (c: GitHubClient, dk: DerivedKey, devKey: DerivedKey) => {
      const remote = await loadRemote(c, dk)
      if (!remote) {
        throw new Error(
          'The data file is missing from the repository. Nothing was changed. If you deleted it on purpose, use "Forget this device" and set up again.'
        )
      }
      const pending = await device.loadPending(devKey)
      client.current = c
      dataKey.current = dk
      deviceKey.current = devKey
      sha.current = remote.sha
      if (pending) {
        let parsed: DataFile | null = null
        try {
          parsed = parseDataFile(pending)
        } catch {
          parsed = null
        }
        if (parsed) {
          setData(mergeData(parsed, remote.data))
          version.current++
          setHasUnsaved(true)
          scheduleSaveRef.current()
        } else {
          setData(remote.data)
        }
      } else {
        version.current = savedVersion.current = 0
        setHasUnsaved(false)
        setData(remote.data)
      }
      setSaveStatus({ kind: 'idle' })
      setPhase({ kind: 'ready' })
    },
    [setData]
  )

  // ── setup ─────────────────────────────────────────────────────────────────

  const probeSetup = useCallback(async (token: string, owner: string, repoName: string): Promise<SetupProbe> => {
    const c = new GitHubClient(token.trim(), { owner: owner.trim(), repo: repoName.trim() })
    const resolvedOwner = owner.trim() || (await c.whoAmI())
    const c2 = new GitHubClient(token.trim(), { owner: resolvedOwner, repo: repoName.trim() })
    try {
      await c2.checkRepo()
    } catch (err) {
      if (err instanceof GitHubError && err.kind === 'not-found') {
        throw new Error(
          `Repository ${resolvedOwner}/${repoName.trim()} was not found, or the token cannot access it.`
        )
      }
      throw err
    }
    const peek = await peekRemote(c2) // throws on anything except a confirmed missing file
    return { owner: resolvedOwner, repo: repoName.trim(), exists: peek !== null }
  }, [])

  const completeSetup = useCallback(
    async (token: string, ref: RepoRef, password: string, expectExisting: boolean) => {
      const c = new GitHubClient(token.trim(), ref)
      const peek = await peekRemote(c)
      if (peek && !expectExisting) {
        throw new Error('A data file appeared in the repository since you checked. Start again to unlock it.')
      }
      if (!peek && expectExisting) {
        throw new Error('The data file could not be found any more. Nothing was changed.')
      }

      let dk: DerivedKey
      if (peek) {
        dk = await deriveKeyFor(password, peek.envelope)
        // Verifies the password: throws WrongPasswordError and nothing is written.
        await loadRemote(c, dk)
      } else {
        dk = await deriveKey(password)
        const initial = createEmptyData()
        // sha = null: GitHub refuses if a file appeared meanwhile, and the retry then fails to
        // decrypt it with this new key — so an existing file is never overwritten.
        await saveWithRetry(c, dk, initial, null, { maxAttempts: 2 })
      }

      const devKey = await deriveKey(password)
      await device.saveDevice(devKey, ref, token.trim())
      device.clearPending()
      setRepo(ref)
      await enterReady(c, dk, devKey)
    },
    [enterReady]
  )

  // ── unlock / lock ─────────────────────────────────────────────────────────

  const unlock = useCallback(
    async (password: string) => {
      try {
        await unlockInner(password)
      } catch (err) {
        clearSecrets() // a failed unlock leaves nothing decrypted in memory
        throw err
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [clearSecrets, enterReady]
  )

  const unlockInner = useCallback(
    async (password: string) => {
      const rec = device.loadDevice()
      if (!rec) {
        setPhase({ kind: 'setup' })
        return
      }
      const devKey = await deriveKeyFor(password, rec.token) // same salt as stored token
      const token = await device.decryptToken(devKey, rec) // WrongPasswordError if wrong
      deviceKey.current = devKey
      const c = new GitHubClient(token, rec.repo)
      client.current = c

      let peek
      try {
        peek = await peekRemote(c)
      } catch (err) {
        if (err instanceof GitHubError && (err.kind === 'bad-token' || err.kind === 'forbidden')) {
          setPhase({ kind: 'needs-token', reason: err.message })
          return
        }
        if (err instanceof GitHubError && err.kind === 'not-found') {
          setPhase({ kind: 'needs-token', reason: 'The token can no longer see the data repository.' })
          return
        }
        throw err
      }
      if (!peek) {
        throw new Error(
          'The data file is missing from the repository. Nothing was changed. If you deleted it on purpose, use "Forget this device" and set up again.'
        )
      }
      const dk = await deriveKeyFor(password, peek.envelope).catch(() => null)
      try {
        // A different salt means the password was changed on another device.
        if (!dk) throw new WrongPasswordError()
        await enterReady(c, dk, devKey)
      } catch (err) {
        if (err instanceof WrongPasswordError || err instanceof KeyMismatchError) {
          setPhase({ kind: 'needs-new-password' })
          return
        }
        throw err
      }
    },
    [enterReady]
  )

  const provideNewPassword = useCallback(
    async (password: string) => {
      const c = client.current
      const rec = device.loadDevice()
      const oldDevKey = deviceKey.current
      if (!c || !rec || !oldDevKey) {
        setPhase({ kind: 'locked' })
        return
      }
      const peek = await peekRemote(c)
      if (!peek) throw new Error('The data file is missing from the repository. Nothing was changed.')
      const dk = await deriveKeyFor(password, peek.envelope)
      await loadRemote(c, dk) // throws WrongPasswordError if still wrong

      // Re-encrypt this device's token (and any unsaved copy) under the new password.
      const pending = await device.loadPending(oldDevKey)
      const token = await device.decryptToken(oldDevKey, rec)
      const newDevKey = await deriveKey(password)
      await device.saveDevice(newDevKey, rec.repo, token)
      if (pending) await device.savePending(newDevKey, pending)
      await enterReady(c, dk, newDevKey)
    },
    [enterReady]
  )

  const lock = useCallback(() => {
    clearSecrets()
    setPhase(device.loadDevice() ? { kind: 'locked' } : { kind: 'setup' })
  }, [clearSecrets])

  // Auto-lock after inactivity.
  useEffect(() => {
    if (phase.kind === 'setup' || phase.kind === 'locked' || phase.kind === 'loading') return
    if (autoLockMinutes <= 0) return
    let last = Date.now()
    const bump = () => {
      last = Date.now()
    }
    const check = () => {
      if (Date.now() - last > autoLockMinutes * 60_000) lock()
    }
    const events = ['pointerdown', 'keydown', 'touchstart', 'wheel', 'scroll'] as const
    events.forEach((e) => window.addEventListener(e, bump, { passive: true }))
    document.addEventListener('visibilitychange', check)
    const t = setInterval(check, 15_000)
    return () => {
      events.forEach((e) => window.removeEventListener(e, bump))
      document.removeEventListener('visibilitychange', check)
      clearInterval(t)
    }
  }, [phase.kind, autoLockMinutes, lock])

  // ── device management ─────────────────────────────────────────────────────

  const replaceToken = useCallback(
    async (token: string) => {
      const rec = device.loadDevice()
      const devKey = deviceKey.current
      if (!rec || !devKey) throw new Error('Unlock first')
      const c = new GitHubClient(token.trim(), rec.repo)
      await c.checkRepo()
      await peekRemote(c) // confirms Contents read access
      await device.saveDevice(devKey, rec.repo, token.trim())
      client.current = c
      if (phase.kind === 'needs-token') {
        // Can't finish unlocking without the password-derived data key; ask again.
        clearSecrets()
        setPhase({ kind: 'locked' })
      } else if (version.current !== savedVersion.current) {
        void runSave()
      }
    },
    [phase.kind, clearSecrets, runSave]
  )

  const changePassword = useCallback(
    async (current: string, next: string) => {
      const rec = device.loadDevice()
      const c = client.current
      const oldDk = dataKey.current
      const local = dataRef.current
      if (!rec || !c || !oldDk || !local) throw new Error('Unlock first')
      // Verify the current password against this device's stored token.
      const check = await deriveKeyFor(current, rec.token)
      const token = await device.decryptToken(check, rec)

      if (saving.current) await saving.current
      const newDk = await deriveKey(next)
      // Write with the new key; on conflict read other devices' changes with the old key.
      const result = await saveWithRetry(c, newDk, dataRef.current ?? local, sha.current, { readKey: oldDk })
      const newDevKey = await deriveKey(next)
      await device.saveDevice(newDevKey, rec.repo, token)
      dataKey.current = newDk
      deviceKey.current = newDevKey
      sha.current = result.sha
      setData(result.data)
      savedVersion.current = version.current
      device.clearPending()
      setHasUnsaved(false)
      unsavedRef.current = new Set()
      setUnsavedIds(new Set())
      setSaveStatus({ kind: 'saved', at: Date.now() })
    },
    [setData]
  )

  const forgetDevice = useCallback(() => {
    clearSecrets()
    device.forgetDevice()
    setRepo(null)
    setPhase({ kind: 'setup' })
  }, [clearSecrets])

  const setAutoLockMinutes = useCallback((m: number) => {
    device.savePrefs({ autoLockMinutes: m })
    setAutoLockState(m)
  }, [])

  const retrySave = useCallback(() => {
    void runSave()
  }, [runSave])

  // ── data operations ───────────────────────────────────────────────────────

  const addLog = useCallback(
    (input: LogInput) => {
      const current = dataRef.current
      if (!current) throw new Error('Locked')
      const { log } = ops.addLog(current, input)
      mutate((d) => ({ ...d, logs: [...d.logs, log] }), [log.id])
    },
    [mutate]
  )

  const updateLog = useCallback((id: string, input: Partial<LogInput>) => mutate((d) => ops.updateLog(d, id, input), [id]), [mutate])
  const deleteLog = useCallback((id: string) => mutate((d) => ops.deleteLogs(d, [id])), [mutate])
  const deleteAllLogs = useCallback(() => mutate((d) => ops.deleteLogs(d, d.logs.map((l) => l.id))), [mutate])

  const addSubstance = useCallback(
    (input: { name: string; color: string }) => {
      const current = dataRef.current
      if (!current) throw new Error('Locked')
      const { substance } = ops.addSubstance(current, input) // validates; throws on duplicate
      mutate((d) => ({ ...d, substances: [...d.substances, substance] }))
      return substance
    },
    [mutate]
  )

  const updateSubstance = useCallback(
    (id: string, input: { name?: string; color?: string }) => {
      const current = dataRef.current
      if (!current) throw new Error('Locked')
      ops.updateSubstance(current, id, input) // validate first
      mutate((d) => ops.updateSubstance(d, id, input))
    },
    [mutate]
  )

  const importRows = useCallback(
    (rows: ImportRow[]) => {
      const current = dataRef.current
      if (!current) throw new Error('Locked')
      const result = ops.importRows(current, rows)
      const before = new Set(current.logs.map((l) => l.id))
      const added = result.data.logs.filter((l) => !before.has(l.id)).map((l) => l.id)
      if (result.imported > 0) mutate(() => result.data, added)
      return { imported: result.imported, skipped: result.skipped }
    },
    [mutate]
  )

  const restoreBackup = useCallback(
    (raw: unknown, reviveDeleted: boolean) => {
      const backup = parseDataFile(raw)
      const incoming = reviveDeleted ? ops.reviveBackup(backup, dataRef.current ?? undefined) : backup
      mutate((d) => mergeData(d, incoming), incoming.logs.map((l) => l.id))
      return { logs: backup.logs.length, substances: backup.substances.length }
    },
    [mutate]
  )

  // ── derived ───────────────────────────────────────────────────────────────

  const substances = useMemo(() => (data ? sortedSubstances(data) : []), [data])
  const logs = useMemo(() => (data ? joinLogs(data) : []), [data])
  const usedUnits = useMemo(() => (data ? ops.distinctDoseUnits(data) : []), [data])

  const value: Ctx = {
    phase,
    saveStatus,
    unsavedIds,
    hasUnsaved,
    data,
    substances,
    logs,
    usedUnits,
    repo,
    autoLockMinutes,
    probeSetup,
    completeSetup,
    unlock,
    provideNewPassword,
    lock,
    replaceToken,
    changePassword,
    forgetDevice,
    setAutoLockMinutes,
    retrySave,
    addLog,
    updateLog,
    deleteLog,
    deleteAllLogs,
    addSubstance,
    updateSubstance,
    importRows,
    restoreBackup,
  }

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}
