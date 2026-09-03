import { computed, onMounted, ref, watch, type Ref } from 'vue'
import { analyzeGrowthWeaponProgress } from '@/lib/armoire/growthWeaponProgress'
import { analyzeGrowthWeaponTargetProgress } from '@/lib/armoire/growthWeaponTarget'
import type {
  ArmoireGrowthWeaponCatalog,
  ArmoireGrowthWeaponProgress,
  ArmoireGrowthWeaponTarget,
  ArmoireGrowthWeaponTargetProgress,
  ArmoireSnapshot
} from '@/lib/armoire/types'
import {
  ARMOIRE_GROWTH_WEAPON_CATALOG_SCHEMA_VERSION,
  isArmoireContractSchemaVersion
} from '@/lib/armoire/types'

export type GrowthWeaponCatalogStatus = 'loading' | 'ready' | 'error'

export interface GrowthWeaponTargetOption {
  id: string
  name?: string
}

export interface UseArmoireGrowthWeaponCatalogResult {
  catalog: Ref<ArmoireGrowthWeaponCatalog | null>
  status: Ref<GrowthWeaponCatalogStatus>
  error: Ref<string | null>
  progress: Ref<ArmoireGrowthWeaponProgress | null>
  target: Ref<ArmoireGrowthWeaponTarget>
  targetProgress: Ref<ArmoireGrowthWeaponTargetProgress | null>
  seriesOptions: Ref<GrowthWeaponTargetOption[]>
  jobOptions: Ref<GrowthWeaponTargetOption[]>
  stageOptions: Ref<GrowthWeaponTargetOption[]>
  setTarget: (target: ArmoireGrowthWeaponTarget) => void
  loadCatalog: () => Promise<void>
  analyze: (snapshot: ArmoireSnapshot) => void
}

const CATALOG_PATH = '/data/armoire-growth-weapon-catalog.json'

export function useArmoireGrowthWeaponCatalog(
  snapshot: Ref<ArmoireSnapshot | null>
): UseArmoireGrowthWeaponCatalogResult {
  const catalog = ref<ArmoireGrowthWeaponCatalog | null>(null)
  const status = ref<GrowthWeaponCatalogStatus>('loading')
  const error = ref<string | null>(null)
  const progress = ref<ArmoireGrowthWeaponProgress | null>(null)
  const target = ref<ArmoireGrowthWeaponTarget>({ seriesIds: [], jobIds: [], stageId: undefined })
  const targetProgress = ref<ArmoireGrowthWeaponTargetProgress | null>(null)

  const seriesOptions = computed<GrowthWeaponTargetOption[]>(() =>
    (catalog.value?.series ?? []).map((series) => ({
      id: series.id,
      name: series.name
    }))
  )

  const jobOptions = computed<GrowthWeaponTargetOption[]>(() => {
    const jobs = new Map<string, string>()
    for (const series of catalog.value?.series ?? []) {
      for (const line of series.weaponLines) {
        if (!jobs.has(line.id)) {
          jobs.set(line.id, line.name ?? line.id)
        }
      }
    }
    return [...jobs.entries()].map(([id, name]) => ({ id, name }))
  })

  const stageOptions = computed<GrowthWeaponTargetOption[]>(() => {
    const stages = new Map<string, string>()
    for (const series of catalog.value?.series ?? []) {
      for (const line of series.weaponLines) {
        for (const stage of line.stages) {
          if (!stages.has(stage.id)) {
            stages.set(stage.id, stage.name ?? stage.id)
          }
        }
      }
    }
    return [...stages.entries()].map(([id, name]) => ({ id, name }))
  })

  function setTarget(next: ArmoireGrowthWeaponTarget): void {
    target.value = {
      seriesIds: [...next.seriesIds],
      jobIds: [...next.jobIds],
      stageId: next.stageId
    }
  }

  async function loadCatalog(): Promise<void> {
    status.value = 'loading'
    error.value = null
    try {
      const response = await fetch(CATALOG_PATH, { headers: { Accept: 'application/json' } })
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`)
      }
      const payload = (await response.json()) as ArmoireGrowthWeaponCatalog
      if (
        !isArmoireContractSchemaVersion(
          payload.schemaVersion,
          ARMOIRE_GROWTH_WEAPON_CATALOG_SCHEMA_VERSION
        )
      ) {
        throw new Error(`unexpected schema: ${payload.schemaVersion}`)
      }
      catalog.value = payload
      status.value = 'ready'
    } catch (caught) {
      status.value = 'error'
      error.value = caught instanceof Error ? caught.message : String(caught)
      catalog.value = null
    }
  }

  function analyze(current: ArmoireSnapshot): void {
    if (!catalog.value) {
      progress.value = null
      targetProgress.value = null
      return
    }
    progress.value = analyzeGrowthWeaponProgress(current, catalog.value)
    targetProgress.value = analyzeGrowthWeaponTargetProgress(current, catalog.value, target.value)
  }

  onMounted(async () => {
    await loadCatalog()
  })

  // Re-analyze whenever the snapshot or the target changes and a catalog exists.
  watch(
    [catalog, snapshot, target],
    ([catalogValue, snapshotValue]) => {
      if (catalogValue && snapshotValue) {
        analyze(snapshotValue)
      } else {
        progress.value = null
        targetProgress.value = null
      }
    },
    { immediate: true }
  )

  return {
    catalog,
    status,
    error,
    progress,
    target,
    targetProgress,
    seriesOptions,
    jobOptions,
    stageOptions,
    setTarget,
    loadCatalog,
    analyze
  }
}
