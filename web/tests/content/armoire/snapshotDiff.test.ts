import { describe, expect, it } from 'vitest'
import { diffArmoireSnapshots } from '@/lib/armoire/diffSnapshots'
import type {
  ArmoireCatalog,
  ArmoireContainerKind,
  ArmoireOwnedItem,
  ArmoireSnapshot
} from '@/lib/armoire/types'

function makeItem(
  itemId: number,
  container: ArmoireContainerKind,
  overrides: Partial<ArmoireOwnedItem> = {}
): ArmoireOwnedItem {
  return {
    itemId,
    container,
    ...overrides
  }
}

function makeSnapshot(generatedAt: string, items: ArmoireOwnedItem[]): ArmoireSnapshot {
  return {
    schemaVersion: 'armoire.snapshot.v1',
    source: 'local-helper',
    generatedAt,
    character: { name: '测试角色', world: '陆行鸟' },
    items
  }
}

/** 最小收藏柜 + 套装目录：3 件收藏柜物品、1 个两件套投影台套装。 */
const catalog: ArmoireCatalog = {
  schemaVersion: 'armoire.catalog.v1',
  generatedAt: '2026-08-04T00:00:00.000Z',
  items: {},
  cabinetItemIds: [1001, 1002, 1003],
  cabinetEntries: [
    { cabinetId: 1, itemId: 1001 },
    { cabinetId: 2, itemId: 1002 },
    { cabinetId: 3, itemId: 1003 }
  ],
  glamourSetItems: [{ setItemId: 5001, setName: '测试套装', pieceItemIds: [2001, 2002] }],
  identicalGroups: [],
  dyes: {}
}

describe('diffArmoireSnapshots 物品增减', () => {
  it('识别新增物品并按容器分组', () => {
    const before = makeSnapshot('2026-08-01T00:00:00.000Z', [])
    const after = makeSnapshot('2026-08-02T00:00:00.000Z', [
      makeItem(1001, 'inventory', { hq: true, dyes: [101, 0] }),
      makeItem(1002, 'glamourDresser')
    ])
    const diff = diffArmoireSnapshots(before, after)

    expect(diff.addedEntryCount).toBe(2)
    expect(diff.addedTotalQuantity).toBe(2)
    expect(diff.removedEntryCount).toBe(0)
    expect(diff.addedByContainer.map((group) => group.container)).toEqual([
      'inventory',
      'glamourDresser'
    ])

    const inventoryEntry = diff.addedByContainer[0].entries[0]
    expect(inventoryEntry).toMatchObject({
      itemId: 1001,
      hq: true,
      dyes: [101, 0],
      quantity: 1
    })
  })

  it('识别减少物品', () => {
    const before = makeSnapshot('2026-08-01T00:00:00.000Z', [
      makeItem(1001, 'inventory'),
      makeItem(1002, 'armoury')
    ])
    const after = makeSnapshot('2026-08-02T00:00:00.000Z', [makeItem(1001, 'inventory')])
    const diff = diffArmoireSnapshots(before, after)

    expect(diff.addedEntryCount).toBe(0)
    expect(diff.removedEntryCount).toBe(1)
    expect(diff.removedByContainer[0]).toMatchObject({ container: 'armoury', totalQuantity: 1 })
    expect(diff.removedByContainer[0].entries[0].itemId).toBe(1002)
  })

  it('容器间移动不算增删', () => {
    const before = makeSnapshot('2026-08-01T00:00:00.000Z', [
      makeItem(1001, 'inventory'),
      makeItem(1002, 'saddlebag')
    ])
    const after = makeSnapshot('2026-08-02T00:00:00.000Z', [
      makeItem(1001, 'retainer', { retainerName: '雇员甲' }),
      makeItem(1002, 'armoire', { cabinetId: 2 })
    ])
    const diff = diffArmoireSnapshots(before, after)

    expect(diff.addedEntryCount).toBe(0)
    expect(diff.removedEntryCount).toBe(0)
    expect(diff.addedByContainer).toEqual([])
    expect(diff.removedByContainer).toEqual([])
  })

  it('数量变化按差值统计', () => {
    const before = makeSnapshot('2026-08-01T00:00:00.000Z', [
      makeItem(3001, 'inventory', { quantity: 2 })
    ])
    const after = makeSnapshot('2026-08-02T00:00:00.000Z', [
      makeItem(3001, 'inventory', { quantity: 5 })
    ])
    const diff = diffArmoireSnapshots(before, after)

    expect(diff.addedTotalQuantity).toBe(3)
    expect(diff.addedByContainer[0].entries[0]).toMatchObject({ itemId: 3001, quantity: 3 })
  })

  it('HQ 与染色变化表现为减少旧状态、新增新状态', () => {
    const before = makeSnapshot('2026-08-01T00:00:00.000Z', [makeItem(4001, 'inventory')])
    const after = makeSnapshot('2026-08-02T00:00:00.000Z', [
      makeItem(4001, 'inventory', { hq: true, dyes: [101, 0] })
    ])
    const diff = diffArmoireSnapshots(before, after)

    expect(diff.addedEntryCount).toBe(1)
    expect(diff.removedEntryCount).toBe(1)
    expect(diff.addedByContainer[0].entries[0]).toMatchObject({ hq: true, dyes: [101, 0] })
    expect(diff.removedByContainer[0].entries[0]).toMatchObject({ hq: false, dyes: [0, 0] })
  })

  it('雇员市场与雇员已装备物品不参与 diff', () => {
    const before = makeSnapshot('2026-08-01T00:00:00.000Z', [])
    const after = makeSnapshot('2026-08-02T00:00:00.000Z', [
      makeItem(6001, 'retainer', { inventoryType: 12002 }),
      makeItem(6002, 'retainer', { containerName: '雇员甲 已装备' }),
      makeItem(6003, 'retainer', { retainerName: '雇员甲' })
    ])
    const diff = diffArmoireSnapshots(before, after)

    expect(diff.addedEntryCount).toBe(1)
    expect(diff.addedByContainer[0].entries[0].itemId).toBe(6003)
  })
})

describe('diffArmoireSnapshots 收集进度变化', () => {
  it('收藏柜收集度与新增收藏柜物品', () => {
    const before = makeSnapshot('2026-08-01T00:00:00.000Z', [
      makeItem(1001, 'armoire', { cabinetId: 1 })
    ])
    const after = makeSnapshot('2026-08-02T00:00:00.000Z', [
      makeItem(1001, 'armoire', { cabinetId: 1 }),
      makeItem(1002, 'armoire', { cabinetId: 2 })
    ])
    const diff = diffArmoireSnapshots(before, after, { catalog })

    expect(diff.cabinetProgress).toMatchObject({
      status: 'ready',
      beforeCount: 1,
      beforeTotal: 3,
      afterCount: 2,
      afterTotal: 3,
      addedItemIds: [1002],
      removedItemIds: []
    })
  })

  it('收藏柜物品移出也会体现', () => {
    const before = makeSnapshot('2026-08-01T00:00:00.000Z', [
      makeItem(1001, 'armoire', { cabinetId: 1 }),
      makeItem(1002, 'armoire', { cabinetId: 2 })
    ])
    const after = makeSnapshot('2026-08-02T00:00:00.000Z', [
      makeItem(1001, 'armoire', { cabinetId: 1 })
    ])
    const diff = diffArmoireSnapshots(before, after, { catalog })

    expect(diff.cabinetProgress.beforeCount).toBe(2)
    expect(diff.cabinetProgress.afterCount).toBe(1)
    expect(diff.cabinetProgress.removedItemIds).toEqual([1002])
  })

  it('套装投影化进度变化', () => {
    const before = makeSnapshot('2026-08-01T00:00:00.000Z', [])
    const after = makeSnapshot('2026-08-02T00:00:00.000Z', [
      makeItem(5001, 'glamourDresser')
    ])
    const diff = diffArmoireSnapshots(before, after, { catalog })

    expect(diff.glamourSetProgress).toMatchObject({
      status: 'ready',
      beforeCount: 0,
      beforeTotal: 1,
      afterCount: 1,
      afterTotal: 1,
      addedItemIds: [5001]
    })
  })

  it('缺少 catalog 时进度标记为 missingCatalog', () => {
    const before = makeSnapshot('2026-08-01T00:00:00.000Z', [])
    const after = makeSnapshot('2026-08-02T00:00:00.000Z', [])
    const diff = diffArmoireSnapshots(before, after)

    expect(diff.cabinetProgress.status).toBe('missingCatalog')
    expect(diff.glamourSetProgress.status).toBe('missingCatalog')
  })
})

describe('diffArmoireSnapshots 容错', () => {
  it('空快照对比结果全为零', () => {
    const diff = diffArmoireSnapshots(
      makeSnapshot('2026-08-01T00:00:00.000Z', []),
      makeSnapshot('2026-08-02T00:00:00.000Z', []),
      { catalog }
    )

    expect(diff.addedEntryCount).toBe(0)
    expect(diff.removedEntryCount).toBe(0)
    expect(diff.cabinetProgress.beforeCount).toBe(0)
    expect(diff.glamourSetProgress.afterCount).toBe(0)
  })

  it('items 缺失或不是数组时不抛异常', () => {
    const brokenBefore = {
      schemaVersion: 'armoire.snapshot.v1',
      source: 'manual-import',
      generatedAt: '2026-08-01T00:00:00.000Z'
    } as unknown as ArmoireSnapshot
    const after = makeSnapshot('2026-08-02T00:00:00.000Z', [makeItem(1001, 'inventory')])

    expect(() => diffArmoireSnapshots(brokenBefore, after)).not.toThrow()
    const diff = diffArmoireSnapshots(brokenBefore, after)
    expect(diff.addedEntryCount).toBe(1)
  })

  it('非法 itemId 条目被忽略', () => {
    const before = makeSnapshot('2026-08-01T00:00:00.000Z', [])
    const after = makeSnapshot('2026-08-02T00:00:00.000Z', [
      makeItem(0, 'inventory'),
      makeItem(-1, 'inventory'),
      makeItem(1001, 'inventory')
    ])
    const diff = diffArmoireSnapshots(before, after)

    expect(diff.addedEntryCount).toBe(1)
    expect(diff.addedByContainer[0].entries[0].itemId).toBe(1001)
  })
})
