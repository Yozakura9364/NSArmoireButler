import { describe, expect, it } from 'vitest'
import { analyzeGrowthWeaponTargetProgress } from '@/lib/armoire/growthWeaponTarget'
import type {
  ArmoireGrowthWeaponCatalog,
  ArmoireGrowthWeaponTarget,
  ArmoireSnapshot
} from '@/lib/armoire/types'

/**
 * Two-series catalog exercising shared materials and per-job stage shapes:
 *   anima  -> pld (base, hyper[needs 17836×5], lord[needs 17836×3])
 *             mnk (base, hyper[needs 17836×5], lord)
 *   eureka -> pld (anemos[needs 21990×1], element[needs 21991×2])
 *             drk (anemos[needs 21990×1], element[needs 21991×2])
 */
const catalog: ArmoireGrowthWeaponCatalog = {
  schemaVersion: 'armoire.growthWeaponCatalog.v1',
  generatedAt: '2026-07-31T00:00:00.000Z',
  gameVersion: '2026.07.16',
  series: [
    {
      id: 'anima',
      name: 'Anima 魂武/元灵武器',
      weaponLines: [
        {
          id: 'pld',
          name: '骑士',
          stages: [
            { id: 'base', order: 1, name: '初始', achievementIds: [1406], itemIds: [13223], materials: [] },
            { id: 'hyper', order: 2, name: '超导', achievementIds: [1499], itemIds: [14870], materials: [{ itemId: 17836, quantity: 5 }] },
            { id: 'lord', order: 3, name: '领主', achievementIds: [1605], itemIds: [15223], materials: [{ itemId: 17836, quantity: 3 }] }
          ]
        },
        {
          id: 'mnk',
          name: '武僧',
          stages: [
            { id: 'base', order: 1, name: '初始', achievementIds: [1407], itemIds: [13224], materials: [] },
            { id: 'hyper', order: 2, name: '超导', achievementIds: [1500], itemIds: [14871], materials: [{ itemId: 17836, quantity: 5 }] },
            { id: 'lord', order: 3, name: '领主', achievementIds: [1606], itemIds: [15224], materials: [] }
          ]
        }
      ]
    },
    {
      id: 'eureka',
      name: 'Eureka 优雷卡/禁地兵装',
      weaponLines: [
        {
          id: 'pld',
          name: '骑士',
          stages: [
            { id: 'anemos', order: 1, name: '常风', achievementIds: [2030], itemIds: [21990], materials: [{ itemId: 21990, quantity: 1 }] },
            { id: 'element', order: 2, name: '元素', achievementIds: [2082], itemIds: [22957], materials: [{ itemId: 21991, quantity: 2 }] }
          ]
        },
        {
          id: 'drk',
          name: '暗黑骑士',
          stages: [
            { id: 'anemos', order: 1, name: '常风', achievementIds: [2032], itemIds: [21992], materials: [{ itemId: 21990, quantity: 1 }] },
            { id: 'element', order: 2, name: '元素', achievementIds: [2084], itemIds: [22959], materials: [{ itemId: 21991, quantity: 2 }] }
          ]
        }
      ]
    }
  ]
}

const allTarget: ArmoireGrowthWeaponTarget = { seriesIds: [], jobIds: [], stageId: undefined }

function makeSnapshot(
  unlockedAchievementIds: number[],
  materials: Array<{ itemId: number; quantity?: number }> = [],
  achievementProbeStatus: 'ready' | 'partial' | 'unavailable' = 'ready',
  materialScan?: ArmoireSnapshot['materialScan']
): ArmoireSnapshot {
  return {
    schemaVersion: 'armoire.snapshot.v1',
    source: 'manual-import',
    generatedAt: '2026-07-31T00:00:00.000Z',
    items: [],
    materials: materials.map((m) => ({
      itemId: m.itemId,
      quantity: m.quantity ?? 1,
      container: 'inventory'
    })),
    achievementProbe: {
      status: achievementProbeStatus,
      unlockedAchievementIds,
      capturedAt: '2026-07-31T00:00:00.000Z'
    },
    materialScan: materialScan ?? {
      status: 'ready',
      scannedContainers: ['inventory'],
      unavailableContainers: [],
      capturedAt: '2026-07-31T00:00:00.000Z'
    }
  }
}

describe('growth weapon target aggregation (T13)', () => {
  it('deducts shared materials once across all target lines (R4)', () => {
    // No achievements, probe ready → every line needs its full chain to the
    // final stage; owned deducted once against the summed total.
    const snapshot = makeSnapshot([], [{ itemId: 17836, quantity: 5 }])
    const result = analyzeGrowthWeaponTargetProgress(snapshot, catalog, allTarget)

    expect(result.lineCount).toBe(4)
    expect(result.unknownLineCount).toBe(0)
    const materials = new Map(result.materials.map((m) => [m.itemId, m]))
    expect(materials.get(17836)?.requiredQuantity).toBe(13) // 8 + 5
    expect(materials.get(17836)?.ownedQuantity).toBe(5)
    expect(materials.get(17836)?.missingQuantity).toBe(8)
    expect(materials.get(21990)?.requiredQuantity).toBe(2) // 1 per eureka line
    expect(materials.get(21991)?.requiredQuantity).toBe(4) // 2 per eureka line
  })

  it('sums remaining requirements across lines and deducts owned once', () => {
    // anima/pld: base done, hyper next → needs 17836×5 + lord 17836×3 = 8
    // anima/mnk: base done, hyper next → needs 17836×5
    // eureka/pld + eureka/drk: anemos done, element next → 21990 gone (anemos
    //   material is only in anemos stage, already passed) and 21991×2 each = 4
    const snapshot = makeSnapshot(
      [1406, 1407, 2030, 2032],
      [{ itemId: 17836, quantity: 6 }, { itemId: 21991, quantity: 1 }]
    )
    const result = analyzeGrowthWeaponTargetProgress(snapshot, catalog, allTarget)

    expect(result.completedLineCount).toBe(0)
    const materials = new Map(result.materials.map((m) => [m.itemId, m]))
    expect(materials.get(17836)?.requiredQuantity).toBe(13) // 8 + 5
    expect(materials.get(17836)?.ownedQuantity).toBe(6)
    expect(materials.get(17836)?.missingQuantity).toBe(7)
    expect(materials.get(21991)?.requiredQuantity).toBe(4)
    expect(materials.get(21991)?.ownedQuantity).toBe(1)
    expect(materials.get(21991)?.missingQuantity).toBe(3)
    expect(materials.get(21990)).toBeUndefined()
  })

  it('excludes lines that already reached the target stage (R1)', () => {
    // anima/pld fully done, anima/mnk at hyper. eureka lines only base.
    const snapshot = makeSnapshot([1406, 1499, 1605, 1407, 1500])
    const result = analyzeGrowthWeaponTargetProgress(snapshot, catalog, allTarget)

    // anima/pld completed; anima/mnk needs lord? mnk lord has no materials.
    // eureka/pld + drk need 21991×2 each (element stage).
    const materials = new Map(result.materials.map((m) => [m.itemId, m]))
    expect(result.completedLineCount).toBe(1)
    // anima/pld excluded → its 8×17836 not required.
    // anima/mnk: base+hyper done, lord(no mat) → no 17836.
    // eureka lines: base done → element(21991×2) each.
    expect(materials.get(17836)).toBeUndefined()
    expect(materials.get(21991)?.requiredQuantity).toBe(4)
  })

  it('targets a specific stage: requirements are the (completed, target] interval (R1\')', () => {
    // anima/pld at base only; target = hyper (stage 2). Needs only hyper's 5×17836,
    // NOT lord's 3.
    const snapshot = makeSnapshot([1406])
    const result = analyzeGrowthWeaponTargetProgress(snapshot, catalog, {
      seriesIds: ['anima'],
      jobIds: ['pld'],
      stageId: 'hyper'
    })
    const materials = new Map(result.materials.map((m) => [m.itemId, m]))
    expect(materials.get(17836)?.requiredQuantity).toBe(5)
    expect(materials.get(17836)?.missingQuantity).toBe(5)
  })

  it('filters by series and job scope', () => {
    const snapshot = makeSnapshot([2030])
    const seriesOnly = analyzeGrowthWeaponTargetProgress(snapshot, catalog, {
      seriesIds: ['eureka'],
      jobIds: [],
      stageId: undefined
    })
    expect(seriesOnly.seriesCount).toBe(1)
    expect(seriesOnly.lineCount).toBe(2)

    const jobOnly = analyzeGrowthWeaponTargetProgress(snapshot, catalog, {
      seriesIds: [],
      jobIds: ['drk'],
      stageId: undefined
    })
    expect(jobOnly.seriesCount).toBe(1)
    expect(jobOnly.lineCount).toBe(1)
    // drk only exists in eureka; eureka/drk at base → element 21991×2
    const materials = new Map(jobOnly.materials.map((m) => [m.itemId, m]))
    expect(materials.get(21991)?.requiredQuantity).toBe(2)
  })

  it('buckets unknown-progress lines and counts them unknown in tallies (R3)', () => {
    const snapshot = makeSnapshot([], [], 'partial')
    const result = analyzeGrowthWeaponTargetProgress(snapshot, catalog, allTarget)
    expect(result.unknownLineCount).toBe(4)
    expect(result.completedLineCount).toBe(0)
    expect(result.materials).toHaveLength(0)
    // Every stage tally is entirely unknown.
    for (const seriesResult of result.series) {
      for (const tally of seriesResult.stageTallies) {
        expect(tally.unknown).toBe(tally.completed + tally.next + tally.locked + tally.unknown)
        expect(tally.completed).toBe(0)
        expect(tally.next).toBe(0)
        expect(tally.locked).toBe(0)
      }
    }
  })

  it('keeps requiredQuantity when the scan is partial but missing is null (R2)', () => {
    const snapshot = makeSnapshot(
      [1406, 1407],
      [],
      'ready',
      {
        status: 'partial',
        scannedContainers: ['inventory'],
        unavailableContainers: ['retainer'],
        capturedAt: '2026-07-31T00:00:00.000Z'
      }
    )
    const result = analyzeGrowthWeaponTargetProgress(snapshot, catalog, allTarget)
    expect(result.materialsReady).toBe(false)
    const materials = new Map(result.materials.map((m) => [m.itemId, m]))
    expect(materials.get(17836)?.requiredQuantity).toBe(13)
    expect(materials.get(17836)?.missingQuantity).toBeNull()
    expect(materials.get(17836)?.status).toBe('unknown')
  })

  it('computes per-stage tallies across lines in scope', () => {
    // anima/pld at base; anima/mnk at hyper; eureka/pld+drk at base.
    const snapshot = makeSnapshot([1406, 1407, 1500, 2030, 2032])
    const result = analyzeGrowthWeaponTargetProgress(snapshot, catalog, allTarget)

    const anima = result.series.find((s) => s.seriesId === 'anima')
    expect(anima?.stageTallies).toEqual([
      { stageId: 'base', order: 1, name: '初始', completed: 2, next: 0, locked: 0, unknown: 0 },
      { stageId: 'hyper', order: 2, name: '超导', completed: 1, next: 1, locked: 0, unknown: 0 },
      { stageId: 'lord', order: 3, name: '领主', completed: 0, next: 1, locked: 1, unknown: 0 }
    ])

    const eureka = result.series.find((s) => s.seriesId === 'eureka')
    expect(eureka?.stageTallies).toEqual([
      { stageId: 'anemos', order: 1, name: '常风', completed: 2, next: 0, locked: 0, unknown: 0 },
      { stageId: 'element', order: 2, name: '元素', completed: 0, next: 2, locked: 0, unknown: 0 }
    ])
  })

  it('counts scope=once materials once per series, not per line', () => {
    const onceCatalog: ArmoireGrowthWeaponCatalog = {
      ...catalog,
      series: [
        {
          id: 'phantom',
          name: 'Phantom',
          weaponLines: [
            {
              id: 'pld',
              name: '骑士',
              stages: [
                { id: 'base', order: 1, name: '半影', achievementIds: [3638], itemIds: [1], materials: [
                  { itemId: 47750, quantity: 3 },
                  { itemId: 47744, quantity: 3, scope: 'once' }
                ] },
                { id: 'umbra', order: 2, name: '本影', achievementIds: [3752], itemIds: [2], materials: [
                  { itemId: 46850, quantity: 3 },
                  { itemId: 46854, quantity: 1, scope: 'once' }
                ] }
              ]
            },
            {
              id: 'war',
              name: '战士',
              stages: [
                { id: 'base', order: 1, name: '半影', achievementIds: [3639], itemIds: [3], materials: [
                  { itemId: 47750, quantity: 3 },
                  { itemId: 47744, quantity: 3, scope: 'once' }
                ] },
                { id: 'umbra', order: 2, name: '本影', achievementIds: [3753], itemIds: [4], materials: [
                  { itemId: 46850, quantity: 3 },
                  { itemId: 46854, quantity: 1, scope: 'once' }
                ] }
              ]
            }
          ]
        }
      ]
    }

    // No achievements: both lines need base+umbra.
    const result = analyzeGrowthWeaponTargetProgress(makeSnapshot([]), onceCatalog, {
      seriesIds: [],
      jobIds: [],
      stageId: undefined
    })
    const materials = new Map(result.materials.map((m) => [m.itemId, m]))
    // perWeapon: 3×2 = 6; once: 3×1 (not ×2)
    expect(materials.get(47750)?.requiredQuantity).toBe(6)
    expect(materials.get(47744)?.requiredQuantity).toBe(3)
    expect(materials.get(46850)?.requiredQuantity).toBe(6)
    expect(materials.get(46854)?.requiredQuantity).toBe(1)
  })

  it('treats a once material as satisfied when any line completed its stage', () => {
    const onceCatalog: ArmoireGrowthWeaponCatalog = {
      ...catalog,
      series: [
        {
          id: 'phantom',
          name: 'Phantom',
          weaponLines: [
            {
              id: 'pld',
              name: '骑士',
              stages: [
                { id: 'base', order: 1, name: '半影', achievementIds: [3638], itemIds: [1], materials: [
                  { itemId: 47750, quantity: 3 },
                  { itemId: 47744, quantity: 3, scope: 'once' }
                ] }
              ]
            },
            {
              id: 'war',
              name: '战士',
              stages: [
                { id: 'base', order: 1, name: '半影', achievementIds: [3639], itemIds: [3], materials: [
                  { itemId: 47750, quantity: 3 },
                  { itemId: 47744, quantity: 3, scope: 'once' }
                ] }
              ]
            }
          ]
        }
      ]
    }

    // pld completed base (3638 unlocked): the once material is satisfied for
    // the whole series even though war has not done it.
    const result = analyzeGrowthWeaponTargetProgress(makeSnapshot([3638]), onceCatalog, {
      seriesIds: [],
      jobIds: [],
      stageId: undefined
    })
    const materials = new Map(result.materials.map((m) => [m.itemId, m]))
    expect(result.completedLineCount).toBe(1)
    expect(materials.get(47750)?.requiredQuantity).toBe(3) // war only
    expect(materials.get(47744)).toBeUndefined() // once, satisfied by pld
  })

  it('treats an unknown stageId target as the final stage', () => {
    const snapshot = makeSnapshot([1406])
    const result = analyzeGrowthWeaponTargetProgress(snapshot, catalog, {
      seriesIds: ['anima'],
      jobIds: ['pld'],
      stageId: 'does-not-exist'
    })
    const materials = new Map(result.materials.map((m) => [m.itemId, m]))
    expect(materials.get(17836)?.requiredQuantity).toBe(8) // hyper 5 + lord 3
  })
})
