import {
  deriveMaterialScanStatus,
  getCompletedStageIndex,
  getStageStatus,
  sumMaterials
} from '@/lib/armoire/growthWeaponProgress'
import type {
  ArmoireGrowthWeaponCatalog,
  ArmoireGrowthWeaponMaterialProgress,
  ArmoireGrowthWeaponStageTally,
  ArmoireGrowthWeaponTarget,
  ArmoireGrowthWeaponTargetProgress,
  ArmoireGrowthWeaponTargetSeries,
  ArmoireProbeStatus,
  ArmoireSnapshot
} from '@/lib/armoire/types'

/**
 * T13 — target-scoped aggregation of growth weapon progress.
 *
 * A target is (series[], jobs[], stage?). Empty series/jobs selects everything;
 * a `stageId` targets one stage (undefined = the final stage of each line).
 *
 * Aggregation rules (confirmed with the user):
 *  - R1: a line is "completed" for the target when its highest achievement-
 *        proven stage index reaches the target index; such lines contribute
 *        nothing to the remaining requirements.
 *  - R1': a line's remaining stages are the interval (completed, target] —
 *        stages strictly after the highest completed stage up to and including
 *        the target stage.
 *  - R2: `missingQuantity` is a definite number only when BOTH the achievement
 *        probe and the material scan are `ready`. Otherwise it stays `null`.
 *        `requiredQuantity` is still shown when the achievement probe is ready
 *        (remaining stages are knowable) even if the scan is partial.
 *  - R3: when the achievement probe is not `ready`, every line's stage
 *        progression is unknown: those lines are bucketed into
 *        `unknownLineCount`, counted as unknown in every stage tally, and
 *        contribute nothing to the definite requirements.
 *  - R4: owned material quantities are summed once per itemId across the
 *        whole snapshot and deducted from the summed requirements; shared
 *        materials across multiple lines are never double-counted.
 */
export function analyzeGrowthWeaponTargetProgress(
  snapshot: ArmoireSnapshot,
  catalog: ArmoireGrowthWeaponCatalog | undefined,
  target: ArmoireGrowthWeaponTarget
): ArmoireGrowthWeaponTargetProgress {
  const achievementStatus = snapshot.achievementProbe?.status ?? 'unavailable'
  const materialStatus = deriveMaterialScanStatus(snapshot.materialScan)
  const unlockedAchievementIds = new Set(snapshot.achievementProbe?.unlockedAchievementIds ?? [])
  const ownedMaterials = sumMaterials(snapshot.materials ?? [])

  const progressKnown = achievementStatus === 'ready'
  const materialsReady = progressKnown && materialStatus === 'ready'

  const seriesIds = target.seriesIds
  const jobIds = target.jobIds

  let lineCount = 0
  let completedLineCount = 0
  let unknownLineCount = 0
  let seriesCount = 0

  const series: ArmoireGrowthWeaponTargetSeries[] = []
  const remainingRequirements = new Map<number, number>()

  for (const catalogSeries of catalog?.series ?? []) {
    if (seriesIds.length > 0 && !seriesIds.includes(catalogSeries.id)) {
      continue
    }

    const linesInScope = catalogSeries.weaponLines.filter(
      (line) => jobIds.length === 0 || jobIds.includes(line.id)
    )
    if (linesInScope.length === 0) {
      continue
    }
    seriesCount += 1

    // Stage tally accumulators keyed by stageId, ordered later.
    const tallyByStageId = new Map<string, ArmoireGrowthWeaponStageTally>()

    // Pass 1: per-line completed index + stage tallies.
    const lineStates = linesInScope.map((line) => {
      const stages = [...line.stages].sort((left, right) => left.order - right.order)
      for (const stage of stages) {
        if (!tallyByStageId.has(stage.id)) {
          tallyByStageId.set(stage.id, {
            stageId: stage.id,
            order: stage.order,
            name: stage.name,
            completed: 0,
            next: 0,
            locked: 0,
            unknown: 0
          })
        }
      }
      const completedIndex = progressKnown
        ? getCompletedStageIndex(stages, unlockedAchievementIds)
        : -1
      return { line, stages, completedIndex }
    })

    // A one-time (scope 'once') material is already satisfied when ANY line in
    // the series completed the stage holding it — completing any weapon's
    // stage implies the one-time series quest for that stage was done.
    const seriesCompletedStageIds = new Set<string>()
    for (const { stages, completedIndex } of lineStates) {
      for (let index = 0; index <= completedIndex && index < stages.length; index += 1) {
        seriesCompletedStageIds.add(stages[index].id)
      }
    }

    const onceAdded = new Set<string>()

    for (const { stages, completedIndex } of lineStates) {
      lineCount += 1

      for (let index = 0; index < stages.length; index += 1) {
        const status = getStageStatus(index, completedIndex, achievementStatus)
        const tally = tallyByStageId.get(stages[index].id)
        if (!tally) {
          continue
        }
        tally[status] += 1
      }

      if (!progressKnown) {
        unknownLineCount += 1
        continue
      }

      const targetIndex = resolveTargetIndex(stages, target.stageId)

      if (completedIndex >= targetIndex) {
        completedLineCount += 1
        continue
      }

      // Remaining stages: (completedIndex, targetIndex]. One-time materials
      // count at most once per series (skip when the stage is already done by
      // another line; dedupe via the onceAdded set).
      for (let index = completedIndex + 1; index <= targetIndex; index += 1) {
        const stage = stages[index]
        for (const material of stage.materials ?? []) {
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

    series.push({
      seriesId: catalogSeries.id,
      name: catalogSeries.name,
      stageTallies: [...tallyByStageId.values()].sort((left, right) => left.order - right.order)
    })
  }

  const materials = [...remainingRequirements.entries()]
    .sort(([left], [right]) => left - right)
    .map(([itemId, requiredQuantity]): ArmoireGrowthWeaponMaterialProgress => {
      const ownedQuantity = ownedMaterials.get(itemId) ?? 0
      return {
        itemId,
        requiredQuantity,
        ownedQuantity,
        missingQuantity: materialsReady ? Math.max(requiredQuantity - ownedQuantity, 0) : null,
        status: materialsReady ? 'ready' : 'unknown'
      }
    })

  return {
    achievementStatus,
    materialStatus,
    materialsReady,
    seriesCount,
    lineCount,
    completedLineCount,
    unknownLineCount,
    series,
    materials
  }
}

function resolveTargetIndex(
  stages: Array<{ id: string; order: number }>,
  targetStageId: string | undefined
): number {
  if (!targetStageId) {
    return stages.length - 1
  }
  const index = stages.findIndex((stage) => stage.id === targetStageId)
  return index >= 0 ? index : stages.length - 1
}

export function isAllTarget(target: ArmoireGrowthWeaponTarget): boolean {
  return target.seriesIds.length === 0 && target.jobIds.length === 0 && !target.stageId
}

export function isDefiniteTargetStatus(status: ArmoireProbeStatus): boolean {
  return status === 'ready'
}
