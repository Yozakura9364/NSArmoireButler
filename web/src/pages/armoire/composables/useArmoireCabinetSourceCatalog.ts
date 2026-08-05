import { ref, shallowRef } from 'vue'
import {
  EMPTY_ARMOIRE_CABINET_SOURCE_CATALOG,
  isArmoireCabinetSourceCatalog
} from '@/lib/armoire/cabinetSource'
import type { ArmoireCabinetSourceCatalog } from '@/lib/armoire/types'

export type ArmoireCabinetSourceCatalogStatus = 'idle' | 'loading' | 'ready' | 'error'

const cabinetSourceCatalogUrl = `${import.meta.env.BASE_URL.replace(/\/?$/, '/')}data/armoire-cabinet-source-catalog.json`

export function useArmoireCabinetSourceCatalog() {
  const catalog = shallowRef<ArmoireCabinetSourceCatalog | null>(null)
  const status = ref<ArmoireCabinetSourceCatalogStatus>('idle')
  const error = ref<string | null>(null)

  async function loadCabinetSourceCatalog(options: { force?: boolean } = {}) {
    if (status.value === 'loading' || (status.value === 'ready' && options.force !== true)) {
      return
    }

    status.value = 'loading'
    error.value = null

    try {
      const response = await fetch(cabinetSourceCatalogUrl)

      if (!response.ok) {
        throw new Error(`${response.status} ${response.statusText}`)
      }

      const payload = (await response.json()) as unknown

      if (!isArmoireCabinetSourceCatalog(payload)) {
        throw new Error('invalid armoire cabinet source catalog')
      }

      catalog.value = payload
      status.value = 'ready'
    } catch (catalogError) {
      catalog.value = EMPTY_ARMOIRE_CABINET_SOURCE_CATALOG
      status.value = 'error'
      error.value = catalogError instanceof Error ? catalogError.message : String(catalogError)
    }
  }

  return {
    catalog,
    status,
    error,
    loadCabinetSourceCatalog
  }
}
