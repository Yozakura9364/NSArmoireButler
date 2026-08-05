import { computed, onBeforeUnmount, onMounted, readonly, ref, watch, type Ref } from 'vue'
import { diffArmoireSnapshots } from '@/lib/armoire/diffSnapshots'
import type { ArmoireCatalog, ArmoireSnapshot } from '@/lib/armoire/types'
import {
  listArmoireSnapshotHistory,
  type ArmoireSnapshotHistoryEntry
} from '@/pages/armoire/services/armoireSnapshotStore'

export type ArmoireSnapshotHistoryStatus = 'idle' | 'loading' | 'ready' | 'error'

export function useArmoireSnapshotHistory(
  activeProfileKey: Ref<string | null>,
  snapshot: Ref<ArmoireSnapshot | null>,
  catalog: Ref<ArmoireCatalog>
) {
  const historyEntries = ref<ArmoireSnapshotHistoryEntry[]>([])
  const status = ref<ArmoireSnapshotHistoryStatus>('idle')
  const error = ref<string | null>(null)
  const beforeKey = ref<string | null>(null)
  const afterKey = ref<string | null>(null)

  // 默认对比最近一次 vs 上一次快照；历史不足两条时等待下一次缓存。
  function applyDefaultSelection(entries: readonly ArmoireSnapshotHistoryEntry[]): void {
    const keys = new Set(entries.map((entry) => entry.key))

    if (!afterKey.value || !keys.has(afterKey.value)) {
      afterKey.value = entries[0]?.key ?? null
    }

    if (!beforeKey.value || !keys.has(beforeKey.value) || beforeKey.value === afterKey.value) {
      beforeKey.value = entries.find((entry) => entry.key !== afterKey.value)?.key ?? null
    }
  }

  async function refreshHistory(): Promise<void> {
    const profileKey = activeProfileKey.value

    if (!profileKey) {
      historyEntries.value = []
      beforeKey.value = null
      afterKey.value = null
      status.value = 'idle'
      error.value = null
      return
    }

    status.value = 'loading'
    error.value = null

    try {
      const entries = await listArmoireSnapshotHistory(profileKey)
      historyEntries.value = entries
      applyDefaultSelection(entries)
      status.value = 'ready'
    } catch (historyError) {
      status.value = 'error'
      error.value = historyError instanceof Error ? historyError.message : String(historyError)
    }
  }

  watch(activeProfileKey, () => {
    void refreshHistory()
  })

  // 快照内容变化后会先异步写入历史（useArmoireCharacterProfiles.cacheSnapshot），
  // 延迟一点再刷新，避免读到写入前的旧历史。
  let refreshTimer = 0
  watch(snapshot, () => {
    if (typeof window === 'undefined') {
      return
    }

    if (refreshTimer !== 0) {
      window.clearTimeout(refreshTimer)
    }

    refreshTimer = window.setTimeout(() => {
      refreshTimer = 0
      void refreshHistory()
    }, 800)
  })

  onMounted(() => {
    void refreshHistory()
  })

  onBeforeUnmount(() => {
    if (refreshTimer !== 0 && typeof window !== 'undefined') {
      window.clearTimeout(refreshTimer)
      refreshTimer = 0
    }
  })

  const beforeEntry = computed(
    () => historyEntries.value.find((entry) => entry.key === beforeKey.value) ?? null
  )
  const afterEntry = computed(
    () => historyEntries.value.find((entry) => entry.key === afterKey.value) ?? null
  )

  const diff = computed(() => {
    if (!beforeEntry.value || !afterEntry.value || beforeEntry.value.key === afterEntry.value.key) {
      return null
    }

    return diffArmoireSnapshots(beforeEntry.value.snapshot, afterEntry.value.snapshot, {
      catalog: catalog.value
    })
  })

  return {
    historyEntries,
    status: readonly(status),
    error: readonly(error),
    beforeKey,
    afterKey,
    beforeEntry,
    afterEntry,
    diff,
    refreshHistory
  }
}
