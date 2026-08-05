import { ArmoireSnapshotError, normalizeArmoireSnapshot } from '@/lib/armoire/normalizeSnapshot'
import type {
  ArmoireContainerKind,
  ArmoireSnapshot,
  ArmoireSnapshotSource
} from '@/lib/armoire/types'
import { ARMOIRE_CONTAINER_KINDS } from '@/lib/armoire/types'

const DATABASE_NAME = 'nsarmoire-character-cache'
const DATABASE_VERSION = 2
const SNAPSHOT_STORE_NAME = 'snapshots'
const SNAPSHOT_HISTORY_STORE_NAME = 'snapshotHistory'

// 每个角色档案最多保留的快照历史条数；超出后按 generatedAt 从旧到新裁剪。
export const ARMOIRE_SNAPSHOT_HISTORY_LIMIT = 12

export interface ArmoireStoredSnapshotProfile {
  key: string
  name?: string
  world?: string
  dataCenter?: string
  source: ArmoireSnapshotSource
  lastDataAt: string
  cachedAt: string
  entryCount: number
  containers: readonly ArmoireContainerKind[]
  retainerNames: readonly string[]
  retainerCount: number
  ignoredItemIds: readonly number[]
}

export interface ArmoireStoredSnapshotRecord extends ArmoireStoredSnapshotProfile {
  snapshot: ArmoireSnapshot
}

export interface ArmoireSnapshotHistoryEntry {
  key: string
  profileKey: string
  generatedAt: string
  cachedAt: string
  entryCount: number
  source: ArmoireSnapshotSource
  snapshot: ArmoireSnapshot
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function normalizeString(value: unknown, maxLength: number): string | undefined {
  if (typeof value !== 'string') {
    return undefined
  }

  const trimmed = value.trim()
  return trimmed ? trimmed.slice(0, maxLength) : undefined
}

function isContainerKind(value: unknown): value is ArmoireContainerKind {
  return ARMOIRE_CONTAINER_KINDS.includes(value as ArmoireContainerKind)
}

function normalizeItemIds(value: unknown): number[] {
  if (!Array.isArray(value)) {
    return []
  }

  return Array.from(
    new Set(
      value.filter((itemId): itemId is number => Number.isInteger(itemId) && itemId > 0)
    )
  ).sort((left, right) => left - right)
}

function normalizeStoredProfile(value: unknown): ArmoireStoredSnapshotProfile | null {
  if (!isRecord(value)) {
    return null
  }

  const key = normalizeString(value.key, 160)
  const source = normalizeString(value.source, 40) as ArmoireSnapshotSource | undefined
  const lastDataAt = normalizeString(value.lastDataAt, 80)
  const cachedAt = normalizeString(value.cachedAt, 80)

  if (!key || !source || !lastDataAt || !cachedAt) {
    return null
  }

  return {
    key,
    name: normalizeString(value.name, 80),
    world: normalizeString(value.world, 80),
    dataCenter: normalizeString(value.dataCenter, 80),
    source,
    lastDataAt,
    cachedAt,
    entryCount:
      typeof value.entryCount === 'number' &&
      Number.isInteger(value.entryCount) &&
      value.entryCount >= 0
        ? value.entryCount
        : 0,
    containers: Array.isArray(value.containers) ? value.containers.filter(isContainerKind) : [],
    retainerNames: Array.isArray(value.retainerNames)
      ? value.retainerNames
          .map((name) => normalizeString(name, 80))
          .filter((name): name is string => Boolean(name))
      : [],
    retainerCount:
      typeof value.retainerCount === 'number' &&
      Number.isInteger(value.retainerCount) &&
      value.retainerCount >= 0
        ? value.retainerCount
        : 0,
    ignoredItemIds: normalizeItemIds(value.ignoredItemIds)
  }
}

function normalizeStoredRecord(value: unknown): ArmoireStoredSnapshotRecord | null {
  if (!isRecord(value)) {
    return null
  }

  const profile = normalizeStoredProfile(value)

  if (!profile) {
    return null
  }

  try {
    return {
      ...profile,
      snapshot: normalizeArmoireSnapshot(value.snapshot)
    }
  } catch (error) {
    if (error instanceof ArmoireSnapshotError) {
      return null
    }

    throw error
  }
}

function normalizeStoredHistoryEntry(value: unknown): ArmoireSnapshotHistoryEntry | null {
  if (!isRecord(value)) {
    return null
  }

  const key = normalizeString(value.key, 320)
  const profileKey = normalizeString(value.profileKey, 160)
  const generatedAt = normalizeString(value.generatedAt, 80)
  const cachedAt = normalizeString(value.cachedAt, 80)
  const source = normalizeString(value.source, 40) as ArmoireSnapshotSource | undefined

  if (!key || !profileKey || !generatedAt || !cachedAt || !source) {
    return null
  }

  try {
    return {
      key,
      profileKey,
      generatedAt,
      cachedAt,
      source,
      entryCount:
        typeof value.entryCount === 'number' &&
        Number.isInteger(value.entryCount) &&
        value.entryCount >= 0
          ? value.entryCount
          : 0,
      snapshot: normalizeArmoireSnapshot(value.snapshot)
    }
  } catch (error) {
    if (error instanceof ArmoireSnapshotError) {
      return null
    }

    throw error
  }
}

function createUnavailableError(): Error {
  return new Error('IndexedDB is not available')
}

function openSnapshotDatabase(): Promise<IDBDatabase> {
  if (typeof window === 'undefined' || !window.indexedDB) {
    return Promise.reject(createUnavailableError())
  }

  return new Promise((resolve, reject) => {
    const request = window.indexedDB.open(DATABASE_NAME, DATABASE_VERSION)

    request.onupgradeneeded = () => {
      const database = request.result

      if (!database.objectStoreNames.contains(SNAPSHOT_STORE_NAME)) {
        const store = database.createObjectStore(SNAPSHOT_STORE_NAME, { keyPath: 'key' })
        store.createIndex('lastDataAt', 'lastDataAt')
      }

      if (!database.objectStoreNames.contains(SNAPSHOT_HISTORY_STORE_NAME)) {
        const historyStore = database.createObjectStore(SNAPSHOT_HISTORY_STORE_NAME, {
          keyPath: 'key'
        })
        historyStore.createIndex('profileKey', 'profileKey')
      }
    }

    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB'))
  })
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'))
  })
}

async function withObjectStore<T>(
  storeName: string,
  mode: IDBTransactionMode,
  callback: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  const database = await openSnapshotDatabase()

  try {
    const transaction = database.transaction(storeName, mode)
    const store = transaction.objectStore(storeName)
    return await requestToPromise(callback(store))
  } finally {
    database.close()
  }
}

async function withSnapshotStore<T>(
  mode: IDBTransactionMode,
  callback: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  return withObjectStore(SNAPSHOT_STORE_NAME, mode, callback)
}

export async function putArmoireSnapshotRecord(record: ArmoireStoredSnapshotRecord): Promise<void> {
  await withSnapshotStore('readwrite', (store) => store.put(record))
}

export async function updateArmoireSnapshotIgnoredItemIds(
  key: string,
  itemIds: readonly number[]
): Promise<void> {
  const record = await getArmoireSnapshotRecord(key)

  if (!record) {
    throw new Error('Armoire profile is not cached')
  }

  await putArmoireSnapshotRecord({
    ...record,
    ignoredItemIds: normalizeItemIds(itemIds)
  })
}

export async function getArmoireSnapshotRecord(
  key: string
): Promise<ArmoireStoredSnapshotRecord | null> {
  const record = await withSnapshotStore('readonly', (store) => store.get(key))
  return normalizeStoredRecord(record)
}

export async function listArmoireSnapshotProfiles(): Promise<ArmoireStoredSnapshotProfile[]> {
  const records = await withSnapshotStore('readonly', (store) => store.getAll())

  return records
    .map(normalizeStoredProfile)
    .filter((profile): profile is ArmoireStoredSnapshotProfile => Boolean(profile))
}

export async function deleteArmoireSnapshotRecord(key: string): Promise<void> {
  await withSnapshotStore('readwrite', (store) => store.delete(key))
}

export function createArmoireSnapshotHistoryEntry(
  profileKey: string,
  snapshot: ArmoireSnapshot
): ArmoireSnapshotHistoryEntry {
  return {
    key: `${profileKey}::${snapshot.generatedAt}`,
    profileKey,
    generatedAt: snapshot.generatedAt,
    cachedAt: new Date().toISOString(),
    entryCount: snapshot.items.length,
    source: snapshot.source,
    snapshot
  }
}

function sortHistoryEntries(
  entries: ArmoireSnapshotHistoryEntry[]
): ArmoireSnapshotHistoryEntry[] {
  return entries.sort(
    (left, right) =>
      new Date(right.generatedAt).getTime() - new Date(left.generatedAt).getTime() ||
      right.cachedAt.localeCompare(left.cachedAt)
  )
}

export async function listArmoireSnapshotHistory(
  profileKey: string
): Promise<ArmoireSnapshotHistoryEntry[]> {
  const records = await withObjectStore(SNAPSHOT_HISTORY_STORE_NAME, 'readonly', (store) =>
    store.index('profileKey').getAll(profileKey)
  )

  return sortHistoryEntries(
    records
      .map(normalizeStoredHistoryEntry)
      .filter((entry): entry is ArmoireSnapshotHistoryEntry => Boolean(entry))
  )
}

export async function putArmoireSnapshotHistoryEntry(
  entry: ArmoireSnapshotHistoryEntry
): Promise<void> {
  await withObjectStore(SNAPSHOT_HISTORY_STORE_NAME, 'readwrite', (store) => store.put(entry))

  // 超出历史条数上限时裁剪最旧的记录。
  const entries = await listArmoireSnapshotHistory(entry.profileKey)

  for (const outdatedEntry of entries.slice(ARMOIRE_SNAPSHOT_HISTORY_LIMIT)) {
    await withObjectStore(SNAPSHOT_HISTORY_STORE_NAME, 'readwrite', (store) =>
      store.delete(outdatedEntry.key)
    )
  }
}

export async function deleteArmoireSnapshotHistory(profileKey: string): Promise<void> {
  const entries = await listArmoireSnapshotHistory(profileKey)

  for (const entry of entries) {
    await withObjectStore(SNAPSHOT_HISTORY_STORE_NAME, 'readwrite', (store) =>
      store.delete(entry.key)
    )
  }
}
