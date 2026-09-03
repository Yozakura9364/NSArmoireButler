import type {
  ArmoireGrowthWeaponCatalog,
  ArmoireGrowthWeaponLine,
  ArmoireGrowthWeaponLineProgress,
  ArmoireGrowthWeaponMaterialProgress,
  ArmoireGrowthWeaponSeriesProgress,
  ArmoireGrowthWeaponStage,
  ArmoireGrowthWeaponStageProgress,
  ArmoireGrowthWeaponStageStatus,
  ArmoireMaterial,
  ArmoireMaterialScan,
  ArmoireProbeStatus,
  ArmoireSnapshot,
  ArmoireGrowthWeaponProgress
} from '@/lib/armoire/types'

export function deriveMaterialScanStatus(scan?: ArmoireMaterialScan): ArmoireProbeStatus {
  if (!scan) {
    return 'unavailable'
  }

  if (scan.status === 'unavailable') {
    return 'unavailable'
  }

  // A scan claiming readiness while some containers are explicitly
  // unavailable must never produce a definitive shortage: treat it as
  // partial so missingQuantity stays null.
  if (scan.status === 'ready' && scan.unavailableContainers.length > 0) {
    return 'partial'
  }

  const coverage = scan.retainerCoverage
  const hasUnscannedRetainers =
    coverage !== undefined &&
    coverage.knownRetainerCount > 0 &&
    coverage.scannedRetainerCount < coverage.knownRetainerCount

  if (scan.status === 'partial' || hasUnscannedRetainers) {
    return 'partial'
  }

  return 'ready'
}

function getQuantity(material: ArmoireMaterial): number {
  return material.quantity && material.quantity > 0 ? material.quantity : 1
}

export function sumMaterials(materials: readonly ArmoireMaterial[]): Map<number, number> {
  const result = new Map<number, number>()

  for (const material of materials) {
    result.set(material.itemId, (result.get(material.itemId) ?? 0) + getQuantity(material))
  }

  return result
}

export function getCompletedStageIndex(
  stages: readonly ArmoireGrowthWeaponStage[],
  unlockedAchievementIds: ReadonlySet<number>
): number {
  let completedIndex = -1

  for (let index = 0; index < stages.length; index += 1) {
    const achievementIds = stages[index].achievementIds
    if (achievementIds.length > 0 && achievementIds.every((id) => unlockedAchievementIds.has(id))) {
      completedIndex = index
    }
  }

  return completedIndex
}

export function getStageStatus(
  index: number,
  completedIndex: number,
  achievementStatus: ArmoireGrowthWeaponProgress['achievementStatus']
): ArmoireGrowthWeaponStageStatus {
  if (achievementStatus === 'unavailable') {
    return 'unknown'
  }

  if (index <= completedIndex) {
    return 'completed'
  }

  if (achievementStatus === 'partial') {
    return 'unknown'
  }

  return index === completedIndex + 1 ? 'next' : 'locked'
}

function analyzeLine(
  snapshot: ArmoireSnapshot,
  line: ArmoireGrowthWeaponLine,
  achievementStatus: ArmoireGrowthWeaponProgress['achievementStatus'],
  unlockedAchievementIds: ReadonlySet<number>
): { progress: ArmoireGrowthWeaponLineProgress; completedIndex: number } {
  const stages = [...line.stages].sort((left, right) => left.order - right.order)
  // Achievement progress is only a definitive source of completion when the
  // probe is fully ready. Under 'partial' (e.g. achievements loaded but some
  // containers unread) or 'unavailable', we must not mark any stage
  // completed: partial data could be stale, and unavailable data proves
  // nothing. getStageStatus then falls through to unknown for every stage.
  const completedIndex =
    achievementStatus === 'ready'
      ? getCompletedStageIndex(stages, unlockedAchievementIds)
      : -1
  const stageItemIds = new Set(stages.flatMap((stage) => stage.itemIds))
  const currentOwnedItemIds = [...new Set(
    snapshot.items
      .filter((item) => stageItemIds.has(item.itemId))
      .map((item) => item.itemId)
  )].sort((left, right) => left - right)
  const stageProgress: ArmoireGrowthWeaponStageProgress[] = stages.map((stage, index) => ({
    stageId: stage.id,
    order: stage.order,
    status: getStageStatus(index, completedIndex, achievementStatus),
    ownedItemIds: currentOwnedItemIds.filter((itemId) => stage.itemIds.includes(itemId))
  }))

  return {
    progress: {
      lineId: line.id,
      name: line.name,
      highestCompletedStageId: completedIndex >= 0 ? stages[completedIndex]?.id : undefined,
      currentOwnedItemIds,
      stages: stageProgress
    },
    completedIndex
  }
}

function toMaterialProgress(
  requirements: Map<number, number>,
  ownedMaterials: Map<number, number>,
  isKnown: boolean
): ArmoireGrowthWeaponMaterialProgress[] {
  return [...requirements.entries()]
    .sort(([left], [right]) => left - right)
    .map(([itemId, requiredQuantity]) => {
      const ownedQuantity = ownedMaterials.get(itemId) ?? 0
      return {
        itemId,
        requiredQuantity,
        ownedQuantity,
        missingQuantity: isKnown ? Math.max(requiredQuantity - ownedQuantity, 0) : null,
        status: isKnown ? 'ready' : 'unknown'
      }
    })
}

export function analyzeGrowthWeaponProgress(
  snapshot: ArmoireSnapshot,
  catalog?: ArmoireGrowthWeaponCatalog
): ArmoireGrowthWeaponProgress {
  const achievementStatus = snapshot.achievementProbe?.status ?? 'unavailable'
  const materialStatus = deriveMaterialScanStatus(snapshot.materialScan)
  const unlockedAchievementIds = new Set(snapshot.achievementProbe?.unlockedAchievementIds ?? [])
  const ownedMaterials = sumMaterials(snapshot.materials ?? [])
  const series: ArmoireGrowthWeaponSeriesProgress[] = []
  const remainingRequirements = new Map<number, number>()

  for (const catalogSeries of catalog?.series ?? []) {
    const weaponLines: ArmoireGrowthWeaponLineProgress[] = []
    const lineStates = catalogSeries.weaponLines.map((line) => {
      const { progress, completedIndex } = analyzeLine(
        snapshot,
        line,
        achievementStatus,
        unlockedAchievementIds
      )
      weaponLines.push(progress)
      const stages = [...line.stages].sort((left, right) => left.order - right.order)
      return { stages, completedIndex }
    })

    // Definite remaining requirements need a ready achievement probe; unknown
    // progress contributes nothing (T13/R3). One-time materials count at most
    // once per series and are satisfied once any line completed their stage.
    if (achievementStatus === 'ready') {
      const seriesCompletedStageIds = new Set<string>()
      for (const { stages, completedIndex } of lineStates) {
        for (let index = 0; index <= completedIndex && index < stages.length; index += 1) {
          seriesCompletedStageIds.add(stages[index].id)
        }
      }
      const onceAdded = new Set<string>()

      for (const { stages, completedIndex } of lineStates) {
        for (let index = completedIndex + 1; index < stages.length; index += 1) {
          const stage = stages[index]
          for (const material of stage.materials) {
            if (material.itemId <= 0 || material.quantity <= 0) {
              continue
            }
            if (material.scope === 'once') {
              const onceKey = `${stage.id}:${material.itemId}`
              if (seriesCompletedStageIds.has(stage.id) || onceAdded.has(onceKey)) {
                continue
              }
              onceAdded.add(onceKey)
            }
            remainingRequirements.set(
              material.itemId,
              (remainingRequirements.get(material.itemId) ?? 0) + material.quantity
            )
          }
        }
      }
    }

    series.push({
      seriesId: catalogSeries.id,
      name: catalogSeries.name,
      weaponLines
    })
  }

  return {
    achievementStatus,
    materialStatus,
    series,
    materials: toMaterialProgress(
      remainingRequirements,
      ownedMaterials,
      achievementStatus === 'ready' && materialStatus === 'ready'
    )
  }
}
