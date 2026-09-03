// 共享数据契约 schema 名。2026-08 由 nsarmoire.* 迁移为中性的 armoire.*；
// 写入方只产出新名，读取方通过 isArmoireContractSchemaVersion 同时接受旧名（legacy alias）。
export const ARMOIRE_SCHEMA_VERSION_PREFIX = 'armoire.' as const
export const ARMOIRE_LEGACY_SCHEMA_VERSION_PREFIX = 'nsarmoire.' as const

export const ARMOIRE_SNAPSHOT_SCHEMA_VERSION = 'armoire.snapshot.v1' as const
export const ARMOIRE_CATALOG_SCHEMA_VERSION = 'armoire.catalog.v1' as const
export const ARMOIRE_CABINET_CATALOG_SCHEMA_VERSION = 'armoire.cabinetCatalog.v1' as const
export const ARMOIRE_CATALOG_DISPLAY_INDEX_SCHEMA_VERSION =
  'armoire.catalogDisplayIndex.v1' as const
export const ARMOIRE_ITEM_DISPLAY_CHUNK_SCHEMA_VERSION = 'armoire.itemDisplayChunk.v1' as const
export const ARMOIRE_CABINET_ITEM_CHUNK_SCHEMA_VERSION = 'armoire.cabinetItemChunk.v1' as const
export const ARMOIRE_GLAMOUR_SET_CATALOG_SCHEMA_VERSION = 'armoire.glamourSetCatalog.v1' as const
export const ARMOIRE_GLAMOUR_SET_CHUNK_SCHEMA_VERSION = 'armoire.glamourSetChunk.v1' as const
export const ARMOIRE_IDENTICAL_MODEL_CATALOG_SCHEMA_VERSION =
  'armoire.identicalModelCatalog.v1' as const
export const ARMOIRE_DYE_CATALOG_SCHEMA_VERSION = 'armoire.dyeCatalog.v1' as const
export const ARMOIRE_CRAFTER_GATHERER_REPLICA_CATALOG_SCHEMA_VERSION =
  'armoire.crafterGathererReplicaCatalog.v1' as const
export const ARMOIRE_STORE_CATALOG_SCHEMA_VERSION = 'armoire.storeCatalog.v1' as const
export const ARMOIRE_STORE_ITEM_DISPLAY_INDEX_SCHEMA_VERSION =
  'armoire.storeItemDisplayIndex.v1' as const
export const ARMOIRE_GROWTH_WEAPON_CATALOG_SCHEMA_VERSION =
  'armoire.growthWeaponCatalog.v1' as const
export const ARMOIRE_CABINET_SOURCE_CATALOG_SCHEMA_VERSION =
  'armoire.cabinetSourceCatalog.v1' as const

// 旧版 nsarmoire.* 与新版 armoire.* 仅前缀不同；按前缀推导 legacy alias，接受两种输入。
export function isArmoireContractSchemaVersion(value: unknown, currentVersion: string): boolean {
  if (value === currentVersion) {
    return true
  }

  return (
    typeof value === 'string' &&
    currentVersion.startsWith(ARMOIRE_SCHEMA_VERSION_PREFIX) &&
    value ===
      `${ARMOIRE_LEGACY_SCHEMA_VERSION_PREFIX}${currentVersion.slice(ARMOIRE_SCHEMA_VERSION_PREFIX.length)}`
  )
}

export const ARMOIRE_GROWTH_WEAPON_SERIES = [
  'zodiac',
  'anima',
  'eureka',
  'resistance',
  'manderville',
  'phantom'
] as const

export type ArmoireGrowthWeaponSeriesId = (typeof ARMOIRE_GROWTH_WEAPON_SERIES)[number]
export type ArmoireProbeStatus = 'ready' | 'partial' | 'unavailable'

export const ARMOIRE_CONTAINER_KINDS = [
  'inventory',
  'saddlebag',
  'retainer',
  'armoury',
  'glamourDresser',
  'armoire',
  'manual'
] as const

export type ArmoireContainerKind = (typeof ARMOIRE_CONTAINER_KINDS)[number]

export const ARMOIRE_DYE_VALUE_CATEGORIES = ['general', 'extra1', 'extra2', 'storeSpecial'] as const

export type ArmoireDyeValueCategory = (typeof ARMOIRE_DYE_VALUE_CATEGORIES)[number]

export const ARMOIRE_STORE_SPECIAL_DYE_IDS = [
  101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114, 115, 116, 117, 118, 119, 120
] as const

export const ARMOIRE_STORE_TAGS = [
  'npcCostume',
  'bonusCostume',
  'collectorEditionBonus',
  'replicaCostume',
  'fanFestivalCostume',
  'crossoverCostume',
  'moonfireFaire',
  'huntingMoon',
  'hatchingTide',
  'theRising',
  'starlightCelebration',
  'valentioneDay',
  'littleLadiesDay',
  'allSaintsWake',
  'heavensturn',
  'goldSaucerFestival'
] as const

export type ArmoireStoreTag = (typeof ARMOIRE_STORE_TAGS)[number]

export const ARMOIRE_STORE_DETAIL_TAGS = ['maleOnly', 'femaleOnly'] as const

export type ArmoireStoreDetailTag = (typeof ARMOIRE_STORE_DETAIL_TAGS)[number]

export const DEFAULT_ARMOIRE_VALUABLE_DYE_CATEGORIES: readonly ArmoireDyeValueCategory[] =
  [] as const

export const DEFAULT_ARMOIRE_VALUABLE_STORE_DYE_IDS: readonly number[] = [101, 102, 103] as const

export type ArmoireSnapshotSource = 'manual-import' | 'local-helper' | 'asvel-compatible'

export interface ArmoireOwnedItem {
  itemId: number
  hq?: boolean
  quantity?: number
  dyes?: [number, number]
  glamourId?: number
  spiritbond?: number
  container: ArmoireContainerKind
  containerName?: string
  slotIndex?: number
  inventoryType?: number
  retainerId?: string
  retainerName?: string
  retainerSlot?: number
  cabinetId?: number
}

export interface ArmoireMaterial {
  itemId: number
  quantity?: number
  container: ArmoireContainerKind
  containerName?: string
  slotIndex?: number
  inventoryType?: number
  retainerId?: string
  retainerName?: string
  retainerSlot?: number
}

export interface ArmoireAchievementProbe {
  status: ArmoireProbeStatus
  unlockedAchievementIds: number[]
  capturedAt: string
}

export interface ArmoireRetainerCoverage {
  knownRetainerCount: number
  scannedRetainerCount: number
}

export interface ArmoireMaterialScan {
  status: ArmoireProbeStatus
  scannedContainers: ArmoireContainerKind[]
  unavailableContainers: ArmoireContainerKind[]
  retainerCoverage?: ArmoireRetainerCoverage
  capturedAt: string
}

export interface ArmoireSnapshot {
  schemaVersion: typeof ARMOIRE_SNAPSHOT_SCHEMA_VERSION
  source: ArmoireSnapshotSource
  generatedAt: string
  character?: {
    id?: string
    name?: string
    world?: string
    dataCenter?: string
  }
  items: ArmoireOwnedItem[]
  materials?: ArmoireMaterial[]
  achievementProbe?: ArmoireAchievementProbe
  materialScan?: ArmoireMaterialScan
}

export interface ArmoireGrowthWeaponMaterialRequirement {
  itemId: number
  quantity: number
  /**
   * 'perWeapon' (default): every weapon line needs its own copies.
   * 'once': a one-time series quest requirement — needed at most once per
   * series no matter how many weapon lines remain, and already satisfied
   * when any line completed the stage holding it.
   */
  scope?: 'perWeapon' | 'once'
}

export interface ArmoireGrowthWeaponStage {
  id: string
  order: number
  name?: string
  itemIds: number[]
  achievementIds: number[]
  materials: ArmoireGrowthWeaponMaterialRequirement[]
}

export interface ArmoireGrowthWeaponLine {
  id: string
  name?: string
  stages: ArmoireGrowthWeaponStage[]
}

export interface ArmoireGrowthWeaponSeries {
  id: ArmoireGrowthWeaponSeriesId
  name?: string
  weaponLines: ArmoireGrowthWeaponLine[]
}

export interface ArmoireGrowthWeaponCatalog {
  schemaVersion: typeof ARMOIRE_GROWTH_WEAPON_CATALOG_SCHEMA_VERSION
  generatedAt: string
  gameVersion?: string
  series: ArmoireGrowthWeaponSeries[]
}

export type ArmoireGrowthWeaponStageStatus = 'completed' | 'next' | 'locked' | 'unknown'

export interface ArmoireGrowthWeaponStageProgress {
  stageId: string
  order: number
  status: ArmoireGrowthWeaponStageStatus
  ownedItemIds: number[]
}

export interface ArmoireGrowthWeaponMaterialProgress {
  itemId: number
  requiredQuantity: number
  ownedQuantity: number
  missingQuantity: number | null
  status: 'ready' | 'unknown'
}

export interface ArmoireGrowthWeaponLineProgress {
  lineId: string
  name?: string
  highestCompletedStageId?: string
  currentOwnedItemIds: number[]
  stages: ArmoireGrowthWeaponStageProgress[]
}

export interface ArmoireGrowthWeaponSeriesProgress {
  seriesId: ArmoireGrowthWeaponSeriesId
  name?: string
  weaponLines: ArmoireGrowthWeaponLineProgress[]
}

export interface ArmoireGrowthWeaponProgress {
  achievementStatus: ArmoireProbeStatus
  materialStatus: ArmoireProbeStatus
  series: ArmoireGrowthWeaponSeriesProgress[]
  materials: ArmoireGrowthWeaponMaterialProgress[]
}

/**
 * A target scope for aggregation (T13). Empty arrays select everything;
 * `stageId` targets a single stage (undefined = the final stage of each line).
 */
export interface ArmoireGrowthWeaponTarget {
  seriesIds: string[]
  jobIds: string[]
  stageId?: string
}

/** Per-stage completion counts across the lines in scope. */
export interface ArmoireGrowthWeaponStageTally {
  stageId: string
  order: number
  name?: string
  completed: number
  next: number
  locked: number
  unknown: number
}

export interface ArmoireGrowthWeaponTargetSeries {
  seriesId: string
  name?: string
  stageTallies: ArmoireGrowthWeaponStageTally[]
}

export interface ArmoireGrowthWeaponTargetProgress {
  achievementStatus: ArmoireProbeStatus
  materialStatus: ArmoireProbeStatus
  /** True only when achievement + material scan are both ready, so every
   *  material row's missingQuantity is a definite number. */
  materialsReady: boolean
  seriesCount: number
  lineCount: number
  /** Lines whose highest completed stage reached the target stage. */
  completedLineCount: number
  /** Lines whose stage progression is unknown (achievement probe not ready). */
  unknownLineCount: number
  series: ArmoireGrowthWeaponTargetSeries[]
  materials: ArmoireGrowthWeaponMaterialProgress[]
}

export interface ArmoireOwnedIndex {
  byItemId: Map<number, ArmoireOwnedItem[]>
  itemIds: Set<number>
  entries: ArmoireOwnedItem[]
}

export type ArmoireModelTuple = [number, number, number, number]
export type ArmoireLocalizedNames = Partial<Record<'zh-CN' | 'en' | 'ja' | 'ko', string>>

export interface ArmoireCatalogItem {
  itemId: number
  name?: string
  localizedNames?: ArmoireLocalizedNames
  iconId?: number
  itemUiCategoryId?: number
  equipSlotCategoryId?: number
  isGlamourous?: boolean
  isTradable?: boolean
  isCabinetStorable?: boolean
  isGlamourSetContainer?: boolean
  pieceItemIds?: number[]
  mainModel?: ArmoireModelTuple
  subModel?: ArmoireModelTuple
  modelKey?: string
  dyeSlotCount?: number
}

export interface ArmoireGlamourSet {
  setItemId: number
  setName?: string
  pieceSlotItemIds?: number[]
  pieceItemIds: number[]
}

export interface ArmoireCabinetEntry {
  cabinetId: number
  itemId: number
  order?: number
  sortKey?: number
  categoryId?: number
  categoryName?: string
  categoryMenuOrder?: number
  categoryHideOrder?: number
  categoryIconId?: number
  subCategoryId?: number
  subCategoryName?: string
  subCategoryOrder?: number
}

export interface ArmoireIdenticalGroup {
  key: string
  itemIds: number[]
}

export interface ArmoireDye {
  dyeId: number
  name?: string
  color?: string
  shade?: number
  subOrder?: number
  valueCategory?: ArmoireDyeValueCategory
}

export interface ArmoireCatalog {
  schemaVersion: typeof ARMOIRE_CATALOG_SCHEMA_VERSION
  generatedAt: string
  gameVersion?: string
  items: Record<number, ArmoireCatalogItem>
  cabinetItemIds: number[]
  cabinetEntries?: ArmoireCabinetEntry[]
  glamourSetItems: ArmoireGlamourSet[]
  identicalGroups: ArmoireIdenticalGroup[]
  dyes: Record<number, ArmoireDye>
  crafterGathererReplicaItemIds?: number[]
  growthWeaponCatalog?: ArmoireGrowthWeaponCatalog
}

export type ArmoireCompactDisplayItem = [
  itemId: number,
  name?: string | null,
  iconId?: number | null,
  dyeSlotCount?: number | null,
  isTradable?: 1 | null,
  localizedNames?: ArmoireLocalizedNames | null
]

export interface ArmoireCabinetCatalog {
  schemaVersion: typeof ARMOIRE_CABINET_CATALOG_SCHEMA_VERSION
  generatedAt: string
  source?: {
    catalogGeneratedAt?: string
  }
  items: Record<number, ArmoireStoreItemDisplay>
  cabinetItemIds: number[]
  cabinetEntries?: ArmoireCabinetEntry[]
  missingItemIds?: number[]
}

export interface ArmoireCatalogDisplayIndex {
  schemaVersion: typeof ARMOIRE_CATALOG_DISPLAY_INDEX_SCHEMA_VERSION
  generatedAt: string
  source?: {
    catalogGeneratedAt?: string
  }
  items: ArmoireCompactDisplayItem[]
  missingItemIds?: number[]
}

export interface ArmoireItemDisplayChunk {
  schemaVersion: typeof ARMOIRE_ITEM_DISPLAY_CHUNK_SCHEMA_VERSION
  generatedAt: string
  source?: {
    catalogGeneratedAt?: string
  }
  chunkKey: string
  chunkSize: number
  items: ArmoireCompactDisplayItem[]
}

export interface ArmoireCabinetItemChunk {
  schemaVersion: typeof ARMOIRE_CABINET_ITEM_CHUNK_SCHEMA_VERSION
  generatedAt: string
  source?: {
    catalogGeneratedAt?: string
  }
  chunkKey: string
  chunkSize: number
  items: ArmoireCompactDisplayItem[]
  cabinetItemIds: number[]
  cabinetEntries?: ArmoireCabinetEntry[]
  missingItemIds?: number[]
}

export interface ArmoireGlamourSetCatalog {
  schemaVersion: typeof ARMOIRE_GLAMOUR_SET_CATALOG_SCHEMA_VERSION
  generatedAt: string
  source?: {
    catalogGeneratedAt?: string
  }
  items: ArmoireCompactDisplayItem[]
  cabinetItemIds: number[]
  glamourSetItems: ArmoireGlamourSet[]
  missingItemIds?: number[]
}

export interface ArmoireGlamourSetChunk {
  schemaVersion: typeof ARMOIRE_GLAMOUR_SET_CHUNK_SCHEMA_VERSION
  generatedAt: string
  source?: {
    catalogGeneratedAt?: string
  }
  chunkKey: string
  chunkSize: number
  items: ArmoireCompactDisplayItem[]
  cabinetItemIds: number[]
  glamourSetItems: ArmoireGlamourSet[]
  missingItemIds?: number[]
}

export interface ArmoireIdenticalModelCatalog {
  schemaVersion: typeof ARMOIRE_IDENTICAL_MODEL_CATALOG_SCHEMA_VERSION
  generatedAt: string
  source?: {
    catalogGeneratedAt?: string
  }
  items: ArmoireCompactDisplayItem[]
  identicalGroups: ArmoireIdenticalGroup[]
  missingItemIds?: number[]
}

export interface ArmoireDyeCatalog {
  schemaVersion: typeof ARMOIRE_DYE_CATALOG_SCHEMA_VERSION
  generatedAt: string
  source?: {
    catalogGeneratedAt?: string
  }
  dyes: Record<number, ArmoireDye>
}

export interface ArmoireCrafterGathererReplicaCatalog {
  schemaVersion: typeof ARMOIRE_CRAFTER_GATHERER_REPLICA_CATALOG_SCHEMA_VERSION
  generatedAt: string
  source?: {
    catalogGeneratedAt?: string
  }
  items: ArmoireCompactDisplayItem[]
  itemIds: number[]
  excludedItemIds?: number[]
  missingItemIds?: number[]
}

export type ArmoireStoreRegion = 'cn' | 'global' | 'tw'
export type ArmoireStoreLinkRegion = 'cn' | 'global' | 'tw' | 'kr'
export type ArmoireStoreRegionalUrls = Partial<Record<ArmoireStoreLinkRegion, string>>
export type ArmoireStoreMappingSource = 'cn-store' | 'global-store' | 'manual'
export type ArmoireStoreLocalizedNames = ArmoireLocalizedNames &
  Partial<Record<'fr' | 'de', string>>
export type ArmoireStoreRegionalPriceLabels = Partial<Record<ArmoireStoreLinkRegion, string>>

export interface ArmoireStoreCatalogSource {
  region: ArmoireStoreLinkRegion
  url: string
  note?: string
}

export interface ArmoireStoreOutfit {
  id: string
  region: ArmoireStoreRegion
  name: string
  localizedNames?: ArmoireStoreLocalizedNames
  storeUrl: string
  regionalStoreUrls?: ArmoireStoreRegionalUrls
  sourceUrl: string
  productId?: string
  skuId?: string
  globalProductId?: string
  globalProductName?: string
  globalItemNames?: string[]
  globalItemUris?: string[]
  priceLabel?: string
  regionalPriceLabels?: ArmoireStoreRegionalPriceLabels
  coverItemId?: number
  itemNames: string[]
  itemIds: number[]
  tags?: ArmoireStoreTag[]
  detailTags?: ArmoireStoreDetailTag[]
  mappingSource?: ArmoireStoreMappingSource
  corrected?: boolean
  needsMapping?: boolean
  notes?: string
}

export interface ArmoireStoreCatalog {
  schemaVersion: typeof ARMOIRE_STORE_CATALOG_SCHEMA_VERSION
  generatedAt: string
  sources: ArmoireStoreCatalogSource[]
  outfits: ArmoireStoreOutfit[]
}

export interface ArmoireStoreItemDisplay {
  itemId: number
  name?: string
  localizedNames?: ArmoireLocalizedNames
  iconId?: number
}

export interface ArmoireStoreItemDisplayIndex {
  schemaVersion: typeof ARMOIRE_STORE_ITEM_DISPLAY_INDEX_SCHEMA_VERSION
  generatedAt: string
  source?: {
    catalogGeneratedAt?: string
    storeCatalogGeneratedAt?: string
  }
  items: Record<number, ArmoireStoreItemDisplay>
  missingItemIds?: number[]
}

export type ArmoireStoreOutfitStatus = 'complete' | 'partial' | 'missing' | 'needsMapping'

export interface ArmoireStoreOutfitState {
  outfit: ArmoireStoreOutfit
  status: ArmoireStoreOutfitStatus
  ownedItemIds: number[]
  missingItemIds: number[]
  ownedItemsByItemId: Record<number, ArmoireOwnedItem[]>
  storedByBucketItemIdsByItemId: Record<number, number[]>
  mappedItemCount: number
  totalItemCount: number
}

export interface ArmoireStoreOutfitAnalysis {
  totalCount: number
  mappedCount: number
  completeCount: number
  partialCount: number
  missingCount: number
  needsMappingCount: number
  outfits: ArmoireStoreOutfitState[]
}

export interface ArmoireContainerDistributionEntry {
  key: string
  container: ArmoireContainerKind
  containerName?: string
  retainerId?: string
  retainerName?: string
  retainerSlot?: number
  entryCount: number
  totalQuantity: number
  dyedEntryCount: number
  uniqueItemCount: number
}

export interface ArmoireBasicAnalysis {
  entryCount: number
  totalQuantity: number
  uniqueItemCount: number
  dyedEntryCount: number
  glamourDresserEntryCount: number
  armoireEntryCount: number
  distribution: ArmoireContainerDistributionEntry[]
}

export type ArmoireCatalogAnalysisStatus = 'ready' | 'missingCatalog'

export interface ArmoireCabinetProgress {
  status: ArmoireCatalogAnalysisStatus
  storedCount: number
  storableCount: number
  transferableItemIds: number[]
  transferableEntriesByItemId: Record<number, ArmoireOwnedItem[]>
  ownedCabinetItemIds: number[]
  dyedOwnedCabinetItemIds: number[]
  missingCabinetItemIds: number[]
}

export interface ArmoireGlamourSetState {
  setItemId: number
  setName?: string
  isStoredAsSet: boolean
  pieceItemIds: number[]
  storedPieceItemIds: number[]
  loosePieceItemIds: number[]
  storedByBucketPieceItemIds: number[]
  loosePieceEntriesByItemId: Record<number, ArmoireGlamourSetPieceEntry[]>
  pieceOwnershipByItemId: Record<number, ArmoireGlamourSetPieceOwnership>
  missingPieceItemIds: number[]
}

export type ArmoireGlamourSetPieceStatus = 'stored' | 'loose' | 'missing'

export interface ArmoireGlamourSetPieceOwnership {
  itemId: number
  storedByBucket: boolean
  looseEntries: ArmoireGlamourSetPieceEntry[]
  status: ArmoireGlamourSetPieceStatus
}

export interface ArmoireGlamourSetPieceEntry {
  itemId: number
  container: ArmoireContainerKind
  containerName?: string
  dyeIds: [number, number]
  valuableDyeIds: number[]
  hasValuableDye: boolean
}

export interface ArmoireGlamourSetProgress {
  status: ArmoireCatalogAnalysisStatus
  storedSetCount: number
  availableSetCount: number
  incompleteStoredSetCount: number
  bucketStorableLoosePieceItemIds: number[]
  storedByBucketPieceItemIds: number[]
  sets: ArmoireGlamourSetState[]
}

export type ArmoireRiskLevel = 'warning' | 'danger'
export type ArmoireDyeResetReason = 'cabinetStorage' | 'glamourSetBasket' | 'preservedStorage'

export interface ArmoireDyeRiskOptions {
  valuableDyeCategories?: readonly ArmoireDyeValueCategory[]
  valuableDyeIds?: readonly number[]
}

export interface ArmoireSnapshotAnalysisOptions extends ArmoireDyeRiskOptions {
  filterToCatalogItems?: boolean
  ignoredItemIds?: readonly number[]
}

export interface ArmoireDyeRiskItem {
  itemId: number
  container: ArmoireContainerKind
  containerName?: string
  dyeIds: [number, number]
  dyedSlotCount: number
  valuableDyeIds: number[]
  valuableDyeCategories: ArmoireDyeValueCategory[]
  hasValuableDye: boolean
  clearsDyeOnStorage: boolean
  resetReasons: ArmoireDyeResetReason[]
  riskLevel: ArmoireRiskLevel
}

export interface ArmoireDyeRiskAnalysis {
  riskItemCount: number
  clearDyeRiskItemCount: number
  valuableDyeRiskItemCount: number
  valuableClearDyeRiskItemCount: number
  highRiskItemCount: number
  selectedValuableDyeCategories: ArmoireDyeValueCategory[]
  selectedValuableDyeIds: number[]
  items: ArmoireDyeRiskItem[]
}

export interface ArmoireTradableItemAnalysis {
  status: ArmoireCatalogAnalysisStatus
  unboundTradableEntryCount: number
  items: ArmoireOwnedItem[]
}

export interface ArmoireReplicaDyeReturn {
  dyeId: number
  count: number
}

export interface ArmoireCrafterGathererReplicaEntry {
  item: ArmoireOwnedItem
  voucherCount: number
  dyeIds: [number, number]
  returnedDyeIds: number[]
}

export interface ArmoireCrafterGathererReplicaAnalysis {
  status: ArmoireCatalogAnalysisStatus
  entryCount: number
  totalQuantity: number
  voucherCount: number
  returnedDyes: ArmoireReplicaDyeReturn[]
  items: ArmoireCrafterGathererReplicaEntry[]
}

export interface ArmoireIdenticalModelGroupState {
  key: string
  ownedItemIds: number[]
  ownedEntryCount: number
  armoireItemIds: number[]
  armoireEntryCount: number
  storageSpaceItemIds: number[]
  storageSpaceEntryCount: number
  storeRelatedItemIds: number[]
  isStoreRelated: boolean
}

export interface ArmoireIdenticalModelAnalysis {
  status: ArmoireCatalogAnalysisStatus
  duplicateGroupCount: number
  groups: ArmoireIdenticalModelGroupState[]
}

export interface ArmoireDuplicateItemGroupState {
  itemId: number
  ownedEntryCount: number
  totalQuantity: number
  isStoreRelated: boolean
}

export interface ArmoireDuplicateItemAnalysis {
  duplicateItemCount: number
  groups: ArmoireDuplicateItemGroupState[]
}

export interface ArmoireSnapshotAnalysis {
  basic: ArmoireBasicAnalysis
  cabinetProgress: ArmoireCabinetProgress
  glamourSetProgress: ArmoireGlamourSetProgress
  dyeRisk: ArmoireDyeRiskAnalysis
  tradableItems: ArmoireTradableItemAnalysis
  crafterGathererReplicas: ArmoireCrafterGathererReplicaAnalysis
  duplicateItems: ArmoireDuplicateItemAnalysis
  identicalModels: ArmoireIdenticalModelAnalysis
  growthWeaponProgress: ArmoireGrowthWeaponProgress
}

export interface ArmoireSnapshotDiffEntry {
  itemId: number
  hq: boolean
  dyes: [number, number]
  quantity: number
  container: ArmoireContainerKind
  containerName?: string
  retainerName?: string
}

export interface ArmoireSnapshotDiffContainerGroup {
  container: ArmoireContainerKind
  entries: ArmoireSnapshotDiffEntry[]
  totalQuantity: number
}

export interface ArmoireSnapshotDiffProgressChange {
  status: ArmoireCatalogAnalysisStatus
  beforeCount: number
  beforeTotal: number
  afterCount: number
  afterTotal: number
  addedItemIds: number[]
  removedItemIds: number[]
}

export interface ArmoireSnapshotDiff {
  addedEntryCount: number
  addedTotalQuantity: number
  removedEntryCount: number
  removedTotalQuantity: number
  addedByContainer: ArmoireSnapshotDiffContainerGroup[]
  removedByContainer: ArmoireSnapshotDiffContainerGroup[]
  cabinetProgress: ArmoireSnapshotDiffProgressChange
  glamourSetProgress: ArmoireSnapshotDiffProgressChange
}

export type ArmoireCabinetSourceKind =
  | 'store'
  | 'seasonalEvent'
  | 'bonus'
  | 'achievement'
  | 'dungeon'
  | 'jobGear'
  | 'quest'
  | 'exchange'
  | 'other'
  | 'unknown'

export interface ArmoireCabinetSourceStoreOutfit {
  id: string
  name?: string
}

export interface ArmoireCabinetSourceFacts {
  itemId: number
  storeOutfits?: ArmoireCabinetSourceStoreOutfit[]
  achievementIds?: number[]
  achievementNames?: string[]
  questIds?: number[]
  questNames?: string[]
  shopNames?: string[]
  patchId?: string
}

export interface ArmoireCabinetSourceCatalogSource {
  name: string
  url: string
  note?: string
}

export interface ArmoireCabinetSourceCatalog {
  schemaVersion: typeof ARMOIRE_CABINET_SOURCE_CATALOG_SCHEMA_VERSION
  generatedAt: string
  sources: ArmoireCabinetSourceCatalogSource[]
  items: Record<number, ArmoireCabinetSourceFacts>
}

export interface ArmoireCabinetItemSource {
  kind: ArmoireCabinetSourceKind
  detail?: string
  storeOutfits: ArmoireCabinetSourceStoreOutfit[]
  patchId?: string
}
