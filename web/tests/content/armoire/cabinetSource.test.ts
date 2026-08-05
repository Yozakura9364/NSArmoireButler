import { describe, expect, it } from 'vitest'
import {
  classifyArmoireCabinetItemSource,
  getArmoireCabinetSourceFacts,
  isArmoireCabinetSourceCatalog
} from '@/lib/armoire/cabinetSource'
import type { ArmoireCabinetSourceCatalog, ArmoireCabinetSourceFacts } from '@/lib/armoire/types'

function makeEntry(
  categoryId: number | undefined,
  categoryName?: string,
  subCategoryName?: string
) {
  return {
    itemId: 1001,
    categoryId,
    categoryName,
    subCategoryName
  }
}

describe('classifyArmoireCabinetItemSource 阶段命中', () => {
  it('商城时装分区命中商城目录时带商品名', () => {
    const source = classifyArmoireCabinetItemSource(
      makeEntry(10, '专属时装', '街头'),
      { itemId: 1001, storeOutfits: [{ id: 'cn-1', name: '街头套装' }] }
    )

    expect(source.kind).toBe('store')
    expect(source.detail).toBe('街头套装')
    expect(source.storeOutfits).toHaveLength(1)
  })

  it('商城时装分区未命中商城目录时退回分区名', () => {
    const source = classifyArmoireCabinetItemSource(makeEntry(9, '角色时装', '雅·修特拉'))

    expect(source.kind).toBe('store')
    expect(source.detail).toBe('雅·修特拉')
    expect(source.storeOutfits).toEqual([])
  })

  it('季节活动分类带活动名与年份', () => {
    const source = classifyArmoireCabinetItemSource(
      makeEntry(2, '季节活动装备2', '红莲节：2024')
    )

    expect(source.kind).toBe('seasonalEvent')
    expect(source.detail).toBe('红莲节：2024')
  })

  it('特典分类', () => {
    expect(
      classifyArmoireCabinetItemSource(makeEntry(4, '特典装备', '纪念特典：晓月之终途')).kind
    ).toBe('bonus')
  })

  it('成就 CSV 精确命中带成就名', () => {
    const source = classifyArmoireCabinetItemSource(
      makeEntry(3, '成就纪念装备', '成就：大国防联军'),
      { itemId: 1001, achievementIds: [537], achievementNames: ['红木叶勋章'] }
    )

    expect(source.kind).toBe('achievement')
    expect(source.detail).toBe('红木叶勋章')
  })

  it('成就分类无 CSV 命中时退回子分类名', () => {
    const source = classifyArmoireCabinetItemSource(makeEntry(3, '成就纪念装备', '成就：战斗'))

    expect(source.kind).toBe('achievement')
    expect(source.detail).toBe('成就：战斗')
  })

  it('迷宫挑战分类带副本名', () => {
    const source = classifyArmoireCabinetItemSource(
      makeEntry(12, '迷宫挑战装备', '丛林竞流生息河岸')
    )

    expect(source.kind).toBe('dungeon')
    expect(source.detail).toBe('丛林竞流生息河岸')
  })

  it('职业专用装备分类带职业名', () => {
    const source = classifyArmoireCabinetItemSource(makeEntry(1, '职业专用装备', '骑士装备'))

    expect(source.kind).toBe('jobGear')
    expect(source.detail).toBe('骑士装备')
  })

  it('未分类物品命中任务奖励', () => {
    const source = classifyArmoireCabinetItemSource(makeEntry(undefined), {
      itemId: 1001,
      questIds: [69777],
      questNames: ['奇妙的旅途']
    })

    expect(source.kind).toBe('quest')
    expect(source.detail).toBe('奇妙的旅途')
  })

  it('未分类物品命中兑换商店', () => {
    const source = classifyArmoireCabinetItemSource(makeEntry(undefined), {
      itemId: 1001,
      shopNames: ['稀少庆典神典石']
    })

    expect(source.kind).toBe('exchange')
    expect(source.detail).toBe('稀少庆典神典石')
  })
})

describe('classifyArmoireCabinetItemSource 优先级与兜底', () => {
  it('成就 CSV 命中优先于季节活动分类', () => {
    const source = classifyArmoireCabinetItemSource(
      makeEntry(2, '季节活动装备2', '红莲节：2024'),
      { itemId: 1001, achievementNames: ['某成就'] }
    )

    expect(source.kind).toBe('achievement')
  })

  it('季节活动分类优先于任务/兑换命中', () => {
    const source = classifyArmoireCabinetItemSource(
      makeEntry(5, '季节活动装备1', '女儿节：2023'),
      { itemId: 1001, questNames: ['某任务'], shopNames: ['某商店'] }
    )

    expect(source.kind).toBe('seasonalEvent')
  })

  it('商城时装分区优先于兑换命中', () => {
    const source = classifyArmoireCabinetItemSource(makeEntry(10, '专属时装', '街头'), {
      itemId: 1001,
      shopNames: ['稀少庆典神典石']
    })

    expect(source.kind).toBe('store')
    expect(source.detail).toBe('街头')
  })

  it('任务命中优先于兑换命中', () => {
    const source = classifyArmoireCabinetItemSource(makeEntry(undefined), {
      itemId: 1001,
      questNames: ['某任务'],
      shopNames: ['某商店']
    })

    expect(source.kind).toBe('quest')
  })

  it('未识别的其他分类进 other 桶并保留分类名', () => {
    const source = classifyArmoireCabinetItemSource(makeEntry(99, '未来新分类', '子类'))

    expect(source.kind).toBe('other')
    expect(source.detail).toBe('子类')
  })

  it('无任何信号时进 unknown 桶', () => {
    expect(classifyArmoireCabinetItemSource(makeEntry(undefined)).kind).toBe('unknown')
    expect(classifyArmoireCabinetItemSource(null).kind).toBe('unknown')
    expect(classifyArmoireCabinetItemSource(undefined, undefined).kind).toBe('unknown')
  })

  it('商城可购叠加不改变主来源', () => {
    const source = classifyArmoireCabinetItemSource(
      makeEntry(2, '季节活动装备2', '红莲节：2019'),
      { itemId: 1001, storeOutfits: [{ id: 'cn-2', name: '红莲节泳装套装' }] }
    )

    expect(source.kind).toBe('seasonalEvent')
    expect(source.storeOutfits[0].name).toBe('红莲节泳装套装')
  })
})

describe('classifyArmoireCabinetItemSource 缺字段容错', () => {
  it('entry 缺 categoryId 但有分类名时进 other 桶', () => {
    const source = classifyArmoireCabinetItemSource(makeEntry(undefined, '某分类'))

    expect(source.kind).toBe('other')
    expect(source.detail).toBe('某分类')
  })

  it('facts 字段缺失或为空数组时不误命中', () => {
    const facts: ArmoireCabinetSourceFacts = { itemId: 1001 }

    expect(classifyArmoireCabinetItemSource(makeEntry(undefined), facts).kind).toBe('unknown')
    expect(
      classifyArmoireCabinetItemSource(makeEntry(undefined), {
        itemId: 1001,
        achievementNames: [],
        questNames: [],
        shopNames: []
      }).kind
    ).toBe('unknown')
  })

  it('patchId 透传', () => {
    const source = classifyArmoireCabinetItemSource(makeEntry(undefined), {
      itemId: 1001,
      patchId: '7.1'
    })

    expect(source.patchId).toBe('7.1')
  })
})

describe('isArmoireCabinetSourceCatalog / getArmoireCabinetSourceFacts', () => {
  const catalog: ArmoireCabinetSourceCatalog = {
    schemaVersion: 'armoire.cabinetSourceCatalog.v1',
    generatedAt: '2026-08-04T00:00:00.000Z',
    sources: [],
    items: {
      1001: { itemId: 1001, storeOutfits: [{ id: 'cn-1', name: '街头套装' }] }
    }
  }

  it('接受合法 catalog', () => {
    expect(isArmoireCabinetSourceCatalog(catalog)).toBe(true)
  })

  it('接受 legacy nsarmoire.* schema 名', () => {
    expect(
      isArmoireCabinetSourceCatalog({
        ...catalog,
        schemaVersion: 'nsarmoire.cabinetSourceCatalog.v1'
      })
    ).toBe(true)
  })

  it('拒绝错误 schema 与坏结构', () => {
    expect(isArmoireCabinetSourceCatalog(null)).toBe(false)
    expect(isArmoireCabinetSourceCatalog({ schemaVersion: 'other' })).toBe(false)
    expect(
      isArmoireCabinetSourceCatalog({
        ...catalog,
        items: { 1001: { itemId: 0 } }
      })
    ).toBe(false)
    expect(
      isArmoireCabinetSourceCatalog({
        ...catalog,
        items: { 1001: { itemId: 1001, questNames: '不是数组' } }
      })
    ).toBe(false)
    expect(
      isArmoireCabinetSourceCatalog({
        ...catalog,
        items: { 1001: { itemId: 1001, storeOutfits: [{ name: '缺 id' }] } }
      })
    ).toBe(false)
    expect(
      isArmoireCabinetSourceCatalog({
        ...catalog,
        items: { 1001: { itemId: 1001, storeOutfits: [{ id: 123 }] } }
      })
    ).toBe(false)
    expect(
      isArmoireCabinetSourceCatalog({
        ...catalog,
        items: { 1001: { itemId: 1001, patchId: 71 } }
      })
    ).toBe(false)
  })

  it('按 itemId 取 facts', () => {
    expect(getArmoireCabinetSourceFacts(catalog, 1001)?.storeOutfits).toHaveLength(1)
    expect(getArmoireCabinetSourceFacts(catalog, 9999)).toBeUndefined()
    expect(getArmoireCabinetSourceFacts(null, 1001)).toBeUndefined()
  })
})
