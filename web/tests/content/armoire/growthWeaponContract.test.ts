import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { deriveMaterialScanStatus } from '@/lib/armoire/growthWeaponProgress'
import {
  ArmoireSnapshotError,
  normalizeArmoireSnapshot
} from '@/lib/armoire/normalizeSnapshot'

function loadFixture(name: string): unknown {
  return JSON.parse(
    readFileSync(new URL(`../../fixtures/growth-weapons/${name}`, import.meta.url), 'utf8')
  )
}

describe('growth weapon snapshot contract fixtures', () => {
  it('accepts the full snapshot with materials, achievements, and retainer coverage', () => {
    const snapshot = normalizeArmoireSnapshot(loadFixture('snapshot-full.json'))

    expect(snapshot.schemaVersion).toBe('armoire.snapshot.v1')
    expect(snapshot.character).toEqual({ name: '测试角色', world: '红玉海' })
    expect(snapshot.items).toHaveLength(2)
    expect(snapshot.materials).toEqual([
      {
        itemId: 5001,
        quantity: 4,
        container: 'inventory',
        containerName: '背包',
        slotIndex: 3,
        inventoryType: 0
      }
    ])
    expect(snapshot.achievementProbe).toEqual({
      status: 'ready',
      unlockedAchievementIds: [129, 130, 131],
      capturedAt: '2026-07-31T00:00:00.000Z'
    })
    expect(snapshot.materialScan).toEqual({
      status: 'ready',
      scannedContainers: ['inventory', 'armoury', 'saddlebag', 'retainer'],
      unavailableContainers: [],
      retainerCoverage: { knownRetainerCount: 2, scannedRetainerCount: 2 },
      capturedAt: '2026-07-31T00:00:00.000Z'
    })
  })

  it('accepts the legacy snapshot without any growth weapon fields', () => {
    const snapshot = normalizeArmoireSnapshot(loadFixture('snapshot-legacy.json'))

    expect(snapshot.schemaVersion).toBe('armoire.snapshot.v1')
    expect(snapshot.materials).toBeUndefined()
    expect(snapshot.achievementProbe).toBeUndefined()
    expect(snapshot.materialScan).toBeUndefined()
    expect(snapshot.items).toHaveLength(1)
  })

  it('accepts the partial snapshot with fewer scanned retainers than known', () => {
    const snapshot = normalizeArmoireSnapshot(loadFixture('snapshot-partial-retainers.json'))

    expect(snapshot.materialScan?.status).toBe('partial')
    expect(snapshot.materialScan?.retainerCoverage).toEqual({
      knownRetainerCount: 3,
      scannedRetainerCount: 1
    })
    expect(deriveMaterialScanStatus(snapshot.materialScan)).toBe('partial')
  })

  it('accepts the unavailable snapshot and derives unavailable material status', () => {
    const snapshot = normalizeArmoireSnapshot(loadFixture('snapshot-unavailable.json'))

    expect(snapshot.achievementProbe?.status).toBe('unavailable')
    expect(deriveMaterialScanStatus(snapshot.materialScan)).toBe('unavailable')
  })

  it('rejects an unknown schema version', () => {
    const invalid = loadFixture('snapshot-full.json') as Record<string, unknown>
    expect(() =>
      normalizeArmoireSnapshot({ ...invalid, schemaVersion: 'armoire.snapshot.v2' })
    ).toThrow(ArmoireSnapshotError)
  })

  it('rejects a null schemaVersion instead of misrouting to Asvel', () => {
    expect(() =>
      normalizeArmoireSnapshot({ schemaVersion: null, items: [] })
    ).toThrow(ArmoireSnapshotError)
  })

  it('rejects a numeric schemaVersion instead of misrouting to Asvel', () => {
    expect(() =>
      normalizeArmoireSnapshot({ schemaVersion: 1, items: [] })
    ).toThrow(ArmoireSnapshotError)
  })

  it('accepts an empty snapshot with a valid schemaVersion', () => {
    const snapshot = normalizeArmoireSnapshot({
      schemaVersion: 'armoire.snapshot.v1',
      source: 'manual-import',
      generatedAt: '2026-07-31T00:00:00.000Z',
      items: []
    })

    expect(snapshot.source).toBe('manual-import')
    expect(snapshot.items).toEqual([])
    expect(snapshot.materials).toBeUndefined()
    expect(snapshot.achievementProbe).toBeUndefined()
    expect(snapshot.materialScan).toBeUndefined()
  })

  it('accepts the legacy nsarmoire.* schema name and re-emits the current name', () => {
    const snapshot = normalizeArmoireSnapshot({
      schemaVersion: 'nsarmoire.snapshot.v1',
      source: 'manual-import',
      generatedAt: '2026-07-31T00:00:00.000Z',
      items: []
    })

    expect(snapshot.schemaVersion).toBe('armoire.snapshot.v1')
    expect(snapshot.items).toEqual([])
  })

  it('accepts an empty bare Asvel array without a schemaVersion', () => {
    const snapshot = normalizeArmoireSnapshot([])

    expect(snapshot.source).toBe('asvel-compatible')
    expect(snapshot.items).toEqual([])
  })

  it('accepts empty Asvel objects without a schemaVersion', () => {
    expect(normalizeArmoireSnapshot({ items: [] }).source).toBe('asvel-compatible')
    expect(normalizeArmoireSnapshot({ dresser: [] }).source).toBe('asvel-compatible')
  })

  it('rejects retainer coverage where scanned count exceeds known count', () => {
    const invalid = loadFixture('snapshot-partial-retainers.json') as {
      materialScan: { retainerCoverage: { knownRetainerCount: number; scannedRetainerCount: number } }
    }
    invalid.materialScan.retainerCoverage = {
      knownRetainerCount: 1,
      scannedRetainerCount: 2
    }
    expect(() => normalizeArmoireSnapshot(invalid)).toThrow(ArmoireSnapshotError)
  })
})

describe('deriveMaterialScanStatus', () => {
  it('returns unavailable when the scan is missing', () => {
    expect(deriveMaterialScanStatus(undefined)).toBe('unavailable')
  })

  it('returns unavailable when the scan is explicitly unavailable', () => {
    expect(
      deriveMaterialScanStatus({
        status: 'unavailable',
        scannedContainers: [],
        unavailableContainers: ['inventory'],
        capturedAt: '2026-07-31T00:00:00.000Z'
      })
    ).toBe('unavailable')
  })

  it('keeps ready when there are no retainers at all', () => {
    expect(
      deriveMaterialScanStatus({
        status: 'ready',
        scannedContainers: ['inventory'],
        unavailableContainers: [],
        retainerCoverage: { knownRetainerCount: 0, scannedRetainerCount: 0 },
        capturedAt: '2026-07-31T00:00:00.000Z'
      })
    ).toBe('ready')
  })

  it('downgrades ready to partial when retainers exist but are not all scanned', () => {
    expect(
      deriveMaterialScanStatus({
        status: 'ready',
        scannedContainers: ['inventory', 'retainer'],
        unavailableContainers: [],
        retainerCoverage: { knownRetainerCount: 3, scannedRetainerCount: 1 },
        capturedAt: '2026-07-31T00:00:00.000Z'
      })
    ).toBe('partial')
  })

  it('keeps ready when all known retainers are scanned', () => {
    expect(
      deriveMaterialScanStatus({
        status: 'ready',
        scannedContainers: ['inventory', 'retainer'],
        unavailableContainers: [],
        retainerCoverage: { knownRetainerCount: 3, scannedRetainerCount: 3 },
        capturedAt: '2026-07-31T00:00:00.000Z'
      })
    ).toBe('ready')
  })

  it('downgrades ready to partial when unavailableContainers is non-empty', () => {
    expect(
      deriveMaterialScanStatus({
        status: 'ready',
        scannedContainers: ['inventory'],
        unavailableContainers: ['retainer'],
        capturedAt: '2026-07-31T00:00:00.000Z'
      })
    ).toBe('partial')
  })

  it('keeps explicit partial even without retainer coverage', () => {
    expect(
      deriveMaterialScanStatus({
        status: 'partial',
        scannedContainers: ['inventory'],
        unavailableContainers: ['retainer'],
        capturedAt: '2026-07-31T00:00:00.000Z'
      })
    ).toBe('partial')
  })

  it('keeps ready when all retainers are scanned even if they were empty', () => {
    // Empty retainers must count toward scannedRetainerCount: a completed
    // probe of an empty retainer is still a completed scan, so coverage
    // should reach ready once every known retainer has been probed.
    expect(
      deriveMaterialScanStatus({
        status: 'ready',
        scannedContainers: ['inventory', 'retainer'],
        unavailableContainers: [],
        retainerCoverage: { knownRetainerCount: 2, scannedRetainerCount: 2 },
        capturedAt: '2026-07-31T00:00:00.000Z'
      })
    ).toBe('ready')
  })

  it('downgrades to partial when empty retainers were never persisted', () => {
    // Regression guard for the SnapshotBuilder path: if a retainer probe that
    // exported zero items is not persisted, scannedRetainerCount stays 0 and
    // the scan must remain partial (not falsely ready).
    expect(
      deriveMaterialScanStatus({
        status: 'ready',
        scannedContainers: ['inventory', 'retainer'],
        unavailableContainers: [],
        retainerCoverage: { knownRetainerCount: 2, scannedRetainerCount: 0 },
        capturedAt: '2026-07-31T00:00:00.000Z'
      })
    ).toBe('partial')
  })

  it('never reports ready while retainer is listed as unavailable', () => {
    // A retainer whose containers are not loaded must not be counted as
    // scanned. Even if the producer optimistically claims coverage, an
    // unavailable retainer forces partial so unread containers are never
    // treated as zero quantity.
    expect(
      deriveMaterialScanStatus({
        status: 'ready',
        scannedContainers: ['inventory'],
        unavailableContainers: ['retainer'],
        retainerCoverage: { knownRetainerCount: 1, scannedRetainerCount: 1 },
        capturedAt: '2026-07-31T00:00:00.000Z'
      })
    ).toBe('partial')
  })
})
