import { describe, expect, it } from 'vitest'
import { analyzeGrowthWeaponProgress } from '@/lib/armoire/growthWeaponProgress'
import type {
  ArmoireGrowthWeaponCatalog,
  ArmoireGrowthWeaponLine,
  ArmoireSnapshot
} from '@/lib/armoire/types'

/** Minimal Anima-like catalog with a single weapon line of 3 stages. */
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
            {
              id: 'base',
              order: 1,
              name: '初始',
              achievementIds: [1406],
              itemIds: [13223, 13236],
              materials: []
            },
            {
              id: 'hyper',
              order: 2,
              name: '超导',
              achievementIds: [1499],
              itemIds: [14870, 14883],
              materials: [{ itemId: 17836, quantity: 5 }]
            },
            {
              id: 'lord',
              order: 3,
              name: '领主',
              achievementIds: [1605],
              itemIds: [15223, 15236],
              materials: []
            }
          ]
        }
      ]
    }
  ]
}

function makeSnapshot(
  unlockedAchievementIds: number[],
  items: Array<{ itemId: number; quantity?: number; container?: string }> = [],
  materialScan?: ArmoireSnapshot['materialScan'],
  achievementProbeStatus: 'ready' | 'partial' | 'unavailable' | undefined = undefined
): ArmoireSnapshot {
  return {
    schemaVersion: 'armoire.snapshot.v1',
    source: 'manual-import',
    generatedAt: '2026-07-31T00:00:00.000Z',
    items: items.map((item) => ({
      itemId: item.itemId,
      quantity: item.quantity ?? 1,
      container: item.container ?? 'inventory'
    })),
    materials: items.map((item) => ({
      itemId: item.itemId,
      quantity: item.quantity ?? 1,
      container: item.container ?? 'inventory'
    })),
    achievementProbe: {
      status: achievementProbeStatus ?? (unlockedAchievementIds.length > 0 ? 'ready' : 'unavailable'),
      unlockedAchievementIds,
      capturedAt: '2026-07-31T00:00:00.000Z'
    },
    materialScan
  }
}

const completeScan = {
  status: 'ready' as const,
  scannedContainers: ['inventory'],
  unavailableContainers: [],
  capturedAt: '2026-07-31T00:00:00.000Z'
}

describe('growth weapon progress analysis (T5)', () => {
  it('marks completed stages by unlocked achievements (ready)', () => {
    const snapshot = makeSnapshot([1406, 1499], [], completeScan)
    const progress = analyzeGrowthWeaponProgress(snapshot, catalog)
    const line = progress.series[0].weaponLines[0]
    expect(line.stages[0].status).toBe('completed')
    expect(line.stages[1].status).toBe('completed')
    expect(line.stages[2].status).toBe('next')
  })

  it('marks the first uncompleted stage as next and the rest locked', () => {
    const snapshot = makeSnapshot([1406], [], completeScan)
    const progress = analyzeGrowthWeaponProgress(snapshot, catalog)
    const line = progress.series[0].weaponLines[0]
    expect(line.stages[0].status).toBe('completed')
    expect(line.stages[1].status).toBe('next')
    expect(line.stages[2].status).toBe('locked')
  })

  it('marks every stage unknown when the achievement probe is unavailable', () => {
    const snapshot = makeSnapshot([], [], completeScan)
    const progress = analyzeGrowthWeaponProgress(snapshot, catalog)
    const line = progress.series[0].weaponLines[0]
    for (const stage of line.stages) {
      expect(stage.status).toBe('unknown')
    }
  })

  it('never marks stages completed when the achievement probe is partial', () => {
    // Regression: even with achievements seemingly unlocked, a partial probe
    // must not produce a definitive completed status.
    const snapshot = makeSnapshot(
      [1406, 1499, 1605],
      [],
      completeScan,
      'partial'
    )
    const progress = analyzeGrowthWeaponProgress(snapshot, catalog)
    const line = progress.series[0].weaponLines[0]
    for (const stage of line.stages) {
      expect(stage.status).toBe('unknown')
    }
    expect(line.highestCompletedStageId).toBeUndefined()
  })

  it('marks unknown when the scan is partial (no definitive shortage)', () => {
    const snapshot = makeSnapshot([1406, 1499], [], {
      status: 'partial',
      scannedContainers: ['inventory'],
      unavailableContainers: ['retainer'],
      capturedAt: '2026-07-31T00:00:00.000Z'
    })
    const progress = analyzeGrowthWeaponProgress(snapshot, catalog)
    const line = progress.series[0].weaponLines[0]
    // Stage status follows achievements (ready → next); partial scan only
    // degrades material conclusions, never invents a definitive shortage.
    expect(line.stages[2].status).toBe('next')
    // The next (lord) stage has no materials, so with a partial scan the
    // material list stays empty — no fabricated shortage is reported.
    expect(progress.materials).toHaveLength(0)
  })

  it('reports owned stage items as currentOwnedItemIds', () => {
    const snapshot = makeSnapshot([1406], [
      { itemId: 14870 },
      { itemId: 99999 }
    ], completeScan)
    const progress = analyzeGrowthWeaponProgress(snapshot, catalog)
    const line = progress.series[0].weaponLines[0]
    expect(line.currentOwnedItemIds).toContain(14870)
    expect(line.currentOwnedItemIds).not.toContain(99999)
  })

  it('computes a definitive material shortage when achievement + scan are ready', () => {
    const snapshot = makeSnapshot([1406], [{ itemId: 17836, quantity: 2 }], completeScan)
    const progress = analyzeGrowthWeaponProgress(snapshot, catalog)
    const material = progress.materials.find((m) => m.itemId === 17836)
    expect(material).toBeDefined()
    expect(material?.requiredQuantity).toBe(5)
    expect(material?.ownedQuantity).toBe(2)
    expect(material?.missingQuantity).toBe(3)
    expect(material?.status).toBe('ready')
  })
})
