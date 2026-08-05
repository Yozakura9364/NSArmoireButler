import type {
  ArmoireCabinetEntry,
  ArmoireCabinetItemSource,
  ArmoireCabinetSourceCatalog,
  ArmoireCabinetSourceFacts,
  ArmoireCabinetSourceKind
} from '@/lib/armoire/types'
import {
  ARMOIRE_CABINET_SOURCE_CATALOG_SCHEMA_VERSION,
  isArmoireContractSchemaVersion
} from '@/lib/armoire/types'

// 收藏柜一级分类（Cabinet.csv.Category）与来源阶段的映射。
// 分类 ID 来自游戏原生 CabinetCategory 表：1 职业专用装备、2/5/6/7/8 季节活动装备、
// 3 成就纪念装备、4 特典装备、9/10/11 角色/专属/吉祥物时装（游戏内即商城时装分区）、12 迷宫挑战装备。
const SEASONAL_EVENT_CATEGORY_IDS = new Set([2, 5, 6, 7, 8])
const STORE_OUTFIT_CATEGORY_IDS = new Set([9, 10, 11])
const ACHIEVEMENT_CATEGORY_ID = 3
const BONUS_CATEGORY_ID = 4
const DUNGEON_CATEGORY_ID = 12
const JOB_GEAR_CATEGORY_ID = 1

export const EMPTY_ARMOIRE_CABINET_SOURCE_CATALOG: ArmoireCabinetSourceCatalog = {
  schemaVersion: ARMOIRE_CABINET_SOURCE_CATALOG_SCHEMA_VERSION,
  generatedAt: '',
  sources: [],
  items: {}
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((entry) => typeof entry === 'string')
}

function isNumberArray(value: unknown): value is number[] {
  return Array.isArray(value) && value.every((entry) => Number.isInteger(entry) && entry > 0)
}

function isStoreOutfitArray(
  value: unknown
): value is ArmoireCabinetSourceFacts['storeOutfits'] {
  return (
    Array.isArray(value) &&
    value.every(
      (entry) =>
        isRecord(entry) &&
        typeof entry.id === 'string' &&
        (entry.name === undefined || typeof entry.name === 'string')
    )
  )
}

export function isArmoireCabinetSourceCatalog(
  value: unknown
): value is ArmoireCabinetSourceCatalog {
  if (!isRecord(value) || !isArmoireContractSchemaVersion(value.schemaVersion, ARMOIRE_CABINET_SOURCE_CATALOG_SCHEMA_VERSION)) {
    return false
  }

  if (typeof value.generatedAt !== 'string' || !Array.isArray(value.sources)) {
    return false
  }

  if (!isRecord(value.items)) {
    return false
  }

  for (const facts of Object.values(value.items)) {
    if (!isRecord(facts) || !Number.isInteger(facts.itemId) || (facts.itemId as number) <= 0) {
      return false
    }

    if (
      (facts.achievementNames !== undefined && !isStringArray(facts.achievementNames)) ||
      (facts.questNames !== undefined && !isStringArray(facts.questNames)) ||
      (facts.shopNames !== undefined && !isStringArray(facts.shopNames)) ||
      (facts.achievementIds !== undefined && !isNumberArray(facts.achievementIds)) ||
      (facts.questIds !== undefined && !isNumberArray(facts.questIds)) ||
      (facts.storeOutfits !== undefined && !isStoreOutfitArray(facts.storeOutfits)) ||
      (facts.patchId !== undefined && typeof facts.patchId !== 'string')
    ) {
      return false
    }
  }

  return true
}

export function getArmoireCabinetSourceFacts(
  catalog: ArmoireCabinetSourceCatalog | null | undefined,
  itemId: number
): ArmoireCabinetSourceFacts | undefined {
  return catalog?.items[itemId]
}

function joinNames(names: readonly string[] | undefined): string | undefined {
  const uniqueNames = Array.from(new Set((names ?? []).filter(Boolean)))
  return uniqueNames.length > 0 ? uniqueNames.join(' / ') : undefined
}

// 多阶段来源规则：按优先级逐个阶段匹配，第一个命中的阶段即主来源；
// 商城目录命中单独作为“商城可购”购买途径叠加输出，不改变主来源判定。
// 全部阶段都匹配不上时进 unknown 桶，不硬填来源。
export function classifyArmoireCabinetItemSource(
  entry: Pick<ArmoireCabinetEntry, 'itemId' | 'categoryId' | 'categoryName' | 'subCategoryName'> | null | undefined,
  facts?: ArmoireCabinetSourceFacts
): ArmoireCabinetItemSource {
  const storeOutfits = facts?.storeOutfits ?? []
  const categoryId = entry?.categoryId ?? 0
  const categoryDetail = entry?.subCategoryName || entry?.categoryName || undefined

  const createSource = (kind: ArmoireCabinetSourceKind, detail?: string): ArmoireCabinetItemSource => ({
    kind,
    detail,
    storeOutfits,
    patchId: facts?.patchId
  })

  // 成就：Achievement.csv 奖励精确命中优先，其次收藏柜成就纪念分类。
  const achievementDetail = joinNames(facts?.achievementNames)

  if (achievementDetail) {
    return createSource('achievement', achievementDetail)
  }

  if (categoryId === ACHIEVEMENT_CATEGORY_ID) {
    return createSource('achievement', categoryDetail)
  }

  if (SEASONAL_EVENT_CATEGORY_IDS.has(categoryId)) {
    return createSource('seasonalEvent', categoryDetail)
  }

  if (categoryId === BONUS_CATEGORY_ID) {
    return createSource('bonus', categoryDetail)
  }

  if (categoryId === DUNGEON_CATEGORY_ID) {
    return createSource('dungeon', categoryDetail)
  }

  if (categoryId === JOB_GEAR_CATEGORY_ID) {
    return createSource('jobGear', categoryDetail)
  }

  // 任务/兑换只对未被收藏柜分类覆盖的物品生效；已被分类覆盖时分类信息更准确。
  const questDetail = joinNames(facts?.questNames)

  if (questDetail) {
    return createSource('quest', questDetail)
  }

  // 角色/专属/吉祥物时装分区即游戏内商城时装分区，优先于兑换命中：
  // 商城时装即使同时可用神典石等兑换，主来源仍跟随游戏原生分区（与“商城购买”预期一致）；
  // 商城目录未命中时退回分区名，不硬填商品名。
  if (STORE_OUTFIT_CATEGORY_IDS.has(categoryId)) {
    return createSource('store', storeOutfits[0]?.name || categoryDetail)
  }

  const shopDetail = joinNames(facts?.shopNames)

  if (shopDetail) {
    return createSource('exchange', shopDetail)
  }

  if (entry?.categoryName) {
    return createSource('other', categoryDetail)
  }

  return createSource('unknown')
}
