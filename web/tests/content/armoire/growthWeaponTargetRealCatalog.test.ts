import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { analyzeGrowthWeaponTargetProgress } from '@/lib/armoire/growthWeaponTarget'
import type { ArmoireGrowthWeaponCatalog, ArmoireSnapshot } from '@/lib/armoire/types'

const catalog = JSON.parse(
  readFileSync('public/data/armoire-growth-weapon-catalog.json', 'utf8')
) as ArmoireGrowthWeaponCatalog

const snapshot: ArmoireSnapshot = {
  schemaVersion: 'nsarmoire.snapshot.v1',
  source: 'manual-import',
  generatedAt: '2026-08-03T00:00:00.000Z',
  items: [],
  materials: [
    { itemId: 13575, quantity: 1, container: 'inventory' },
    { itemId: 14899, quantity: 2, container: 'inventory' },
    { itemId: 47750, quantity: 3, container: 'inventory' }
  ],
  achievementProbe: {
    status: 'ready',
    unlockedAchievementIds: [1406, 1499],
    capturedAt: '2026-08-03T00:00:00.000Z'
  },
  materialScan: {
    status: 'ready',
    scannedContainers: ['inventory'],
    unavailableContainers: [],
    capturedAt: '2026-08-03T00:00:00.000Z'
  }
}

describe('growth weapon target aggregation against the real catalog', () => {
  it('runs over the full 6-series catalog without error', () => {
    const result = analyzeGrowthWeaponTargetProgress(snapshot, catalog, {
      seriesIds: [],
      jobIds: [],
      stageId: undefined
    })
    expect(result.seriesCount).toBe(6)
    expect(result.lineCount).toBe(95)
    expect(result.unknownLineCount).toBe(0)
    // Only lines that reached their FINAL stage count as completed; with just
    // anima/pld at hyper, no line is fully done yet.
    expect(result.completedLineCount).toBe(0)
    // Materials present and every row has a definite missing quantity.
    expect(result.materials.length).toBeGreaterThan(0)
    for (const material of result.materials) {
      expect(material.missingQuantity).not.toBeNull()
      expect(material.status).toBe('ready')
    }

    // Phantom once-vs-perWeapon semantics against the community tracking
    // sheet (发光武器材料进度追踪表 1.58): 新月矿石 3×21 jobs = 63, while the
    // one-time 半魂晶 counts once per series (3, not 63).
    const materials = new Map(result.materials.map((m) => [m.itemId, m]))
    expect(materials.get(47750)?.requiredQuantity).toBe(63)
    expect(materials.get(47744)?.requiredQuantity).toBe(3)
    expect(materials.get(50974)?.requiredQuantity).toBe(100) // 消幻晶α once
  })

  it('deducts the real snapshot materials against requirements once', () => {
    const result = analyzeGrowthWeaponTargetProgress(snapshot, catalog, {
      seriesIds: ['anima'],
      jobIds: ['pld'],
      stageId: undefined
    })
    const materials = new Map(result.materials.map((m) => [m.itemId, m]))
    // anima/pld: base done, hyper done → lord onwards (硬灵性岩 60 + 水晶砂 60 +
    // 活性化晶簇 50 + 神秘结晶 15 + 古代附魔墨水 1).
    expect(materials.get(15840)?.requiredQuantity).toBe(60)
    expect(materials.get(16064)?.requiredQuantity).toBe(50)
    // 星极水晶(13575) is in base stage → already passed, so not required now.
    expect(materials.get(13575)).toBeUndefined()
    // 亚拉戈绝灵油(14899) is hyper stage → already passed.
    expect(materials.get(14899)).toBeUndefined()
  })

  it('stage-scoped target on the real catalog (anima/pld to 领主)', () => {
    const result = analyzeGrowthWeaponTargetProgress(snapshot, catalog, {
      seriesIds: ['anima'],
      jobIds: ['pld'],
      stageId: 'lord'
    })
    const materials = new Map(result.materials.map((m) => [m.itemId, m]))
    // To 领主 (order 3), base+hyper done → only lord stage's materials:
    // 硬灵性岩 60 + 水晶砂 60.
    expect(materials.get(15840)?.requiredQuantity).toBe(60)
    expect(materials.get(15841)?.requiredQuantity).toBe(60)
    expect(materials.get(16064)).toBeUndefined() // 灵慧 not in (completed, target]
  })

  it('per-series stage tallies cover all stages with consistent line counts', () => {
    const result = analyzeGrowthWeaponTargetProgress(snapshot, catalog, {
      seriesIds: [],
      jobIds: [],
      stageId: undefined
    })
    for (const seriesResult of result.series) {
      let lineTotal = 0
      for (const tally of seriesResult.stageTallies) {
        const rowTotal = tally.completed + tally.next + tally.locked + tally.unknown
        if (lineTotal === 0) lineTotal = rowTotal
        expect(rowTotal).toBe(lineTotal)
      }
      expect(lineTotal).toBeGreaterThan(0)
    }
  })
})
