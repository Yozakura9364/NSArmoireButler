import { analyzeCabinetProgress } from '@/lib/armoire/analyzeCabinetProgress'
import { analyzeGlamourSets } from '@/lib/armoire/analyzeGlamourSets'
import { buildOwnedIndex, getOwnedItemQuantity } from '@/lib/armoire/buildOwnedIndex'
import { createArmoireCabinetCatalogView } from '@/lib/armoire/cabinetDomain'
import { hasCabinetCatalog, hasGlamourSetCatalog } from '@/lib/armoire/catalog'
import { filterArmoireSnapshotForActionableItems } from '@/lib/armoire/filterSnapshot'
import type {
  ArmoireCatalog,
  ArmoireContainerKind,
  ArmoireOwnedItem,
  ArmoireSnapshot,
  ArmoireSnapshotDiff,
  ArmoireSnapshotDiffContainerGroup,
  ArmoireSnapshotDiffEntry,
  ArmoireSnapshotDiffProgressChange
} from '@/lib/armoire/types'

// 增减统计与现有分析同一口径：雇员市场/雇员已装备物品不参与 diff。
const CONTAINER_GROUP_ORDER: ArmoireContainerKind[] = [
  'inventory',
  'armoury',
  'saddlebag',
  'retainer',
  'glamourDresser',
  'armoire',
  'manual'
]

interface ArmoireDiffContainerSlice {
  quantity: number
  containerName?: string
  retainerName?: string
}

interface ArmoireDiffItemAggregate {
  itemId: number
  hq: boolean
  dyes: [number, number]
  totalQuantity: number
  containers: Map<ArmoireContainerKind, ArmoireDiffContainerSlice>
}

export interface ArmoireSnapshotDiffOptions {
  catalog?: ArmoireCatalog
}

function getSnapshotItems(snapshot: ArmoireSnapshot | null | undefined): ArmoireOwnedItem[] {
  return Array.isArray(snapshot?.items) ? snapshot.items : []
}

// 同一件物品的身份键：itemId + HQ + 染色。染色变化会表现为“减少旧染色 + 新增新染色”。
function getDiffItemKey(item: ArmoireOwnedItem): string {
  const dyes = item.dyes ?? [0, 0]
  return `${item.itemId}|${item.hq === true ? 1 : 0}|${dyes[0] ?? 0}/${dyes[1] ?? 0}`
}

function aggregateSnapshotItems(snapshot: ArmoireSnapshot): Map<string, ArmoireDiffItemAggregate> {
  const aggregates = new Map<string, ArmoireDiffItemAggregate>()

  for (const item of getSnapshotItems(snapshot)) {
    if (!Number.isInteger(item.itemId) || item.itemId <= 0) {
      continue
    }

    const key = getDiffItemKey(item)
    const quantity = getOwnedItemQuantity(item)
    let aggregate = aggregates.get(key)

    if (!aggregate) {
      aggregate = {
        itemId: item.itemId,
        hq: item.hq === true,
        dyes: [item.dyes?.[0] ?? 0, item.dyes?.[1] ?? 0],
        totalQuantity: 0,
        containers: new Map()
      }
      aggregates.set(key, aggregate)
    }

    aggregate.totalQuantity += quantity
    const slice = aggregate.containers.get(item.container)

    if (slice) {
      slice.quantity += quantity
    } else {
      aggregate.containers.set(item.container, {
        quantity,
        containerName: item.containerName,
        retainerName: item.retainerName
      })
    }
  }

  return aggregates
}

function compareContainerKind(
  left: ArmoireContainerKind,
  right: ArmoireContainerKind
): number {
  return CONTAINER_GROUP_ORDER.indexOf(left) - CONTAINER_GROUP_ORDER.indexOf(right)
}

// 把净增减数量分配到容器：以目标快照（新增看 after、减少看 before）中该物品所在的容器为准，
// 每个容器最多承担它实际持有的数量。容器间移动净增量为零，不会出现在结果里。
function attributeDeltaToContainers(
  aggregate: ArmoireDiffItemAggregate,
  deltaQuantity: number
): ArmoireSnapshotDiffEntry[] {
  const entries: ArmoireSnapshotDiffEntry[] = []
  let remaining = deltaQuantity
  const containers = Array.from(aggregate.containers.entries()).sort(([left], [right]) =>
    compareContainerKind(left, right)
  )

  for (const [container, slice] of containers) {
    if (remaining <= 0) {
      break
    }

    const quantity = Math.min(remaining, slice.quantity)

    if (quantity <= 0) {
      continue
    }

    entries.push({
      itemId: aggregate.itemId,
      hq: aggregate.hq,
      dyes: aggregate.dyes,
      quantity,
      container,
      containerName: slice.containerName,
      retainerName: slice.retainerName
    })
    remaining -= quantity
  }

  return entries
}

function buildContainerGroups(
  beforeItems: Map<string, ArmoireDiffItemAggregate>,
  afterItems: Map<string, ArmoireDiffItemAggregate>,
  direction: 'added' | 'removed'
): ArmoireSnapshotDiffContainerGroup[] {
  const groups = new Map<ArmoireContainerKind, ArmoireSnapshotDiffEntry[]>()
  const sourceItems = direction === 'added' ? afterItems : beforeItems
  const counterItems = direction === 'added' ? beforeItems : afterItems

  for (const [key, aggregate] of sourceItems) {
    const counterQuantity = counterItems.get(key)?.totalQuantity ?? 0
    const delta = aggregate.totalQuantity - counterQuantity

    if (delta <= 0) {
      continue
    }

    for (const entry of attributeDeltaToContainers(aggregate, delta)) {
      const entries = groups.get(entry.container)

      if (entries) {
        entries.push(entry)
      } else {
        groups.set(entry.container, [entry])
      }
    }
  }

  return Array.from(groups.entries())
    .sort(([left], [right]) => compareContainerKind(left, right))
    .map(([container, entries]) => ({
      container,
      entries: entries.sort(
        (left, right) =>
          left.itemId - right.itemId || Number(left.hq) - Number(right.hq) || left.quantity - right.quantity
      ),
      totalQuantity: entries.reduce((total, entry) => total + entry.quantity, 0)
    }))
}

function getArmoireContainerItemIds(snapshot: ArmoireSnapshot): Set<number> {
  const itemIds = new Set<number>()

  for (const item of getSnapshotItems(snapshot)) {
    if (item.container === 'armoire') {
      itemIds.add(item.itemId)
    }
  }

  return itemIds
}

function diffIdSet(beforeIds: ReadonlySet<number>, afterIds: ReadonlySet<number>): {
  addedItemIds: number[]
  removedItemIds: number[]
} {
  const addedItemIds: number[] = []
  const removedItemIds: number[] = []

  for (const itemId of afterIds) {
    if (!beforeIds.has(itemId)) {
      addedItemIds.push(itemId)
    }
  }

  for (const itemId of beforeIds) {
    if (!afterIds.has(itemId)) {
      removedItemIds.push(itemId)
    }
  }

  return {
    addedItemIds: addedItemIds.sort((left, right) => left - right),
    removedItemIds: removedItemIds.sort((left, right) => left - right)
  }
}

function createMissingCatalogProgressChange(): ArmoireSnapshotDiffProgressChange {
  return {
    status: 'missingCatalog',
    beforeCount: 0,
    beforeTotal: 0,
    afterCount: 0,
    afterTotal: 0,
    addedItemIds: [],
    removedItemIds: []
  }
}

function diffCabinetProgress(
  before: ArmoireSnapshot,
  after: ArmoireSnapshot,
  catalog: ArmoireCatalog | undefined
): ArmoireSnapshotDiffProgressChange {
  if (!catalog || !hasCabinetCatalog(catalog)) {
    return createMissingCatalogProgressChange()
  }

  const cabinetCatalog = createArmoireCabinetCatalogView(catalog)
  const beforeProgress = analyzeCabinetProgress(before, cabinetCatalog, buildOwnedIndex(before))
  const afterProgress = analyzeCabinetProgress(after, cabinetCatalog, buildOwnedIndex(after))
  const { addedItemIds, removedItemIds } = diffIdSet(
    getArmoireContainerItemIds(before),
    getArmoireContainerItemIds(after)
  )

  return {
    status: 'ready',
    beforeCount: beforeProgress.storedCount,
    beforeTotal: beforeProgress.storableCount,
    afterCount: afterProgress.storedCount,
    afterTotal: afterProgress.storableCount,
    addedItemIds,
    removedItemIds
  }
}

function getStoredGlamourSetItemIds(
  snapshot: ArmoireSnapshot,
  catalog: ArmoireCatalog
): { storedSetCount: number; availableSetCount: number; storedSetItemIds: Set<number> } {
  const progress = analyzeGlamourSets(buildOwnedIndex(snapshot), catalog)
  const storedSetItemIds = new Set(
    progress.sets.filter((set) => set.isStoredAsSet).map((set) => set.setItemId)
  )

  return {
    storedSetCount: progress.storedSetCount,
    availableSetCount: progress.availableSetCount,
    storedSetItemIds
  }
}

function diffGlamourSetProgress(
  before: ArmoireSnapshot,
  after: ArmoireSnapshot,
  catalog: ArmoireCatalog | undefined
): ArmoireSnapshotDiffProgressChange {
  if (!catalog || !hasGlamourSetCatalog(catalog)) {
    return createMissingCatalogProgressChange()
  }

  const beforeProgress = getStoredGlamourSetItemIds(before, catalog)
  const afterProgress = getStoredGlamourSetItemIds(after, catalog)
  const { addedItemIds, removedItemIds } = diffIdSet(
    beforeProgress.storedSetItemIds,
    afterProgress.storedSetItemIds
  )

  return {
    status: 'ready',
    beforeCount: beforeProgress.storedSetCount,
    beforeTotal: beforeProgress.availableSetCount,
    afterCount: afterProgress.storedSetCount,
    afterTotal: afterProgress.availableSetCount,
    addedItemIds,
    removedItemIds
  }
}

export function diffArmoireSnapshots(
  before: ArmoireSnapshot,
  after: ArmoireSnapshot,
  options: ArmoireSnapshotDiffOptions = {}
): ArmoireSnapshotDiff {
  const actionableBefore = filterArmoireSnapshotForActionableItems({
    ...before,
    items: getSnapshotItems(before)
  })
  const actionableAfter = filterArmoireSnapshotForActionableItems({
    ...after,
    items: getSnapshotItems(after)
  })
  const beforeItems = aggregateSnapshotItems(actionableBefore)
  const afterItems = aggregateSnapshotItems(actionableAfter)
  const addedByContainer = buildContainerGroups(beforeItems, afterItems, 'added')
  const removedByContainer = buildContainerGroups(beforeItems, afterItems, 'removed')
  const sumGroups = (groups: ArmoireSnapshotDiffContainerGroup[]) => ({
    entryCount: groups.reduce((total, group) => total + group.entries.length, 0),
    totalQuantity: groups.reduce((total, group) => total + group.totalQuantity, 0)
  })
  const added = sumGroups(addedByContainer)
  const removed = sumGroups(removedByContainer)

  return {
    addedEntryCount: added.entryCount,
    addedTotalQuantity: added.totalQuantity,
    removedEntryCount: removed.entryCount,
    removedTotalQuantity: removed.totalQuantity,
    addedByContainer,
    removedByContainer,
    cabinetProgress: diffCabinetProgress(actionableBefore, actionableAfter, options.catalog),
    glamourSetProgress: diffGlamourSetProgress(actionableBefore, actionableAfter, options.catalog)
  }
}
