import type { DataFile, Log, Substance } from '@/lib/types'

export const T = (n: number) => new Date(Date.UTC(2025, 0, 1, 0, 0, n)).toISOString()

export function sub(id: string, name = id, at = T(0)): Substance {
  return { id, name, unit: null, color: '#fff', created_at: at, updated_at: at }
}

export function log(id: string, at = T(1), extra: Partial<Log> = {}): Log {
  return {
    id,
    substance_id: 's1',
    logged_at: '2025-01-01T12:00:00.000Z',
    dose: null,
    dose_unit: null,
    doses: null,
    rating: null,
    notes: null,
    location: null,
    created_at: at,
    updated_at: at,
    ...extra,
  }
}

export function data(logs: Log[] = [], tombstones: DataFile['tombstones'] = [], substances = [sub('s1')]): DataFile {
  return { schemaVersion: 1, substances, logs, tombstones }
}
