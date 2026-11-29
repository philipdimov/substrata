import { describe, expect, it } from 'vitest'
import { mergeData, countUnexplainedLosses } from '@/lib/data/merge'
import { deleteLogs } from '@/lib/data/ops'
import { data, log, T } from './helpers'

const ids = (d: { logs: { id: string }[] }) => d.logs.map((l) => l.id).sort()

describe('mergeData', () => {
  it('keeps entries added on either device', () => {
    const m = mergeData(data([log('a')]), data([log('b')]))
    expect(ids(m)).toEqual(['a', 'b'])
  })

  it('newer edit wins regardless of argument order', () => {
    const older = data([log('a', T(1), { notes: 'old' })])
    const newer = data([log('a', T(5), { notes: 'new' })])
    expect(mergeData(older, newer).logs[0].notes).toBe('new')
    expect(mergeData(newer, older).logs[0].notes).toBe('new')
  })

  it('propagates deletions from either side', () => {
    const base = data([log('a'), log('b')])
    const deletedOnA = deleteLogs(base, ['a'])
    expect(ids(mergeData(deletedOnA, base))).toEqual(['b'])
    expect(ids(mergeData(base, deletedOnA))).toEqual(['b'])
  })

  it('keeps an entry edited after it was deleted elsewhere', () => {
    const deleted = data([], [{ id: 'a', kind: 'log', deleted_at: T(3) }])
    const editedLater = data([log('a', T(9), { notes: 'kept' })])
    expect(ids(mergeData(deleted, editedLater))).toEqual(['a'])
  })

  it('a new entry on one device survives a delete on another', () => {
    const base = data([log('a')])
    const deviceA = deleteLogs(base, ['a'])
    const deviceB = data([log('a'), log('new', T(2))])
    const m = mergeData(deviceA, deviceB)
    expect(ids(m)).toEqual(['new'])
    expect(countUnexplainedLosses(deviceB, m)).toBe(0)
  })

  it('is idempotent, commutative and associative', () => {
    const a = data([log('a', T(1)), log('x', T(4), { notes: 'A' })])
    const b = deleteLogs(data([log('b', T(2)), log('x', T(3), { notes: 'B' })]), ['b'])
    const c = data([log('c', T(5)), log('b', T(1))])
    const norm = (d: ReturnType<typeof mergeData>) => JSON.stringify({ l: [...d.logs].sort((p, q) => p.id.localeCompare(q.id)), t: [...d.tombstones].sort((p, q) => p.id.localeCompare(q.id)) })
    expect(norm(mergeData(a, a))).toBe(norm(mergeData(a, data())))
    expect(norm(mergeData(a, b))).toBe(norm(mergeData(b, a)))
    expect(norm(mergeData(mergeData(a, b), c))).toBe(norm(mergeData(a, mergeData(b, c))))
  })

  it('merges substances by ID too', () => {
    const a = data([], [], [{ id: 's1', name: 'Old', unit: null, color: '#000', created_at: T(0), updated_at: T(0) }])
    const b = data([], [], [{ id: 's1', name: 'Renamed', unit: null, color: '#000', created_at: T(0), updated_at: T(2) }, { id: 's2', name: 'New', unit: null, color: '#111', created_at: T(1), updated_at: T(1) }])
    const m = mergeData(a, b)
    expect(m.substances.map((s) => s.name).sort()).toEqual(['New', 'Renamed'])
  })
})

describe('restore from backup', () => {
  it('merges a backup without removing current entries, and keeps later deletions unless revived', async () => {
    const { reviveBackup } = await import('@/lib/data/ops')
    const { parseDataFile } = await import('@/lib/data/schema')
    const backup = parseDataFile(JSON.parse(JSON.stringify(data([log('old', T(1)), log('gone', T(1))]))))
    const current = deleteLogs(data([log('old', T(1)), log('gone', T(1)), log('new', T(5))]), ['gone'])
    expect(ids(mergeData(current, backup))).toEqual(['new', 'old'])
    expect(ids(mergeData(current, reviveBackup(backup, current)))).toEqual(['gone', 'new', 'old'])
  })

  it('rejects files that are not Substrata backups', async () => {
    const { parseDataFile } = await import('@/lib/data/schema')
    expect(() => parseDataFile({ foo: 1 })).toThrow()
    expect(() => parseDataFile({ schemaVersion: 99, substances: [], logs: [] })).toThrow(/schema version 99/)
  })
})
