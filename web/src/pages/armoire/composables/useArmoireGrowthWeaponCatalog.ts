import { onMounted, ref, watch, type Ref } from 'vue'
import { analyzeGrowthWeaponProgress } from '@/lib/armoire/growthWeaponProgress'
import type {
  ArmoireGrowthWeaponCatalog,
  ArmoireGrowthWeaponProgress,
  ArmoireSnapshot
} from '@/lib/armoire/types'
import {
  ARMOIRE_GROWTH_WEAPON_CATALOG_SCHEMA_VERSION,
  isArmoireContractSchemaVersion
} from '@/lib/armoire/types'

export type GrowthWeaponCatalogStatus = 'loading' | 'ready' | 'error'

export interface UseArmoireGrowthWeaponCatalogResult {
  catalog: Ref<ArmoireGrowthWeaponCatalog | null>
  status: Ref<GrowthWeaponCatalogStatus>
  error: Ref<string | null>
  progress: Ref<ArmoireGrowthWeaponProgress | null>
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
      return
    }
    progress.value = analyzeGrowthWeaponProgress(current, catalog.value)
  }

  onMounted(async () => {
    await loadCatalog()
  })

  // Re-analyze whenever the snapshot changes and a catalog is present.
  watch(
    [catalog, snapshot],
    ([catalogValue, snapshotValue]) => {
      if (catalogValue && snapshotValue) {
        analyze(snapshotValue)
      } else {
        progress.value = null
      }
    },
    { immediate: true }
  )

  return {
    catalog,
    status,
    error,
    progress,
    loadCatalog,
    analyze
  }
}
