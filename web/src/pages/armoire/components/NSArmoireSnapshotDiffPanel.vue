<template>
  <section class="nsarmoire-panel ns-workbench-panel nsarmoire-snapshot-diff">
    <div class="nsarmoire-panel__header ns-workbench-panel__header">
      <h2 class="ns-heading-bloom ns-workbench-panel__title">
        {{ t(textKeys.nsarmoireSnapshotDiffTitle) }}
      </h2>
      <span v-if="historyEntries.length" class="nsarmoire-snapshot-diff__history-count">
        {{ historyCountLabel }}
      </span>
    </div>

    <AppStatus
      v-if="status === 'error'"
      tone="danger"
      compact
      :title="t(textKeys.nsarmoireSnapshotDiffError)"
      :message="error ?? undefined"
    />
    <AppStatus
      v-else-if="status === 'loading' && !historyEntries.length"
      tone="loading"
      compact
      :message="t(textKeys.nsarmoireCharacterLocalProfileLoading)"
    />
    <AppStatus
      v-else-if="historyEntries.length === 0"
      tone="info"
      :message="t(textKeys.nsarmoireSnapshotDiffEmpty)"
    />
    <AppStatus
      v-else-if="historyEntries.length === 1"
      tone="info"
      :message="t(textKeys.nsarmoireSnapshotDiffNeedTwo)"
    />

    <template v-else>
      <div class="nsarmoire-snapshot-diff__selectors">
        <AppField
          :label="t(textKeys.nsarmoireSnapshotDiffBefore)"
          for-id="nsarmoire-snapshot-diff-before"
          density="compact"
        >
          <select
            id="nsarmoire-snapshot-diff-before"
            :value="beforeKey"
            @change="updateSelection('before', $event)"
          >
            <option v-for="entry in historyEntries" :key="entry.key" :value="entry.key">
              {{ getSnapshotOptionLabel(entry) }}
            </option>
          </select>
        </AppField>

        <AppField
          :label="t(textKeys.nsarmoireSnapshotDiffAfter)"
          for-id="nsarmoire-snapshot-diff-after"
          density="compact"
        >
          <select
            id="nsarmoire-snapshot-diff-after"
            :value="afterKey"
            @change="updateSelection('after', $event)"
          >
            <option v-for="entry in historyEntries" :key="entry.key" :value="entry.key">
              {{ getSnapshotOptionLabel(entry) }}
            </option>
          </select>
        </AppField>
      </div>

      <AppStatus
        v-if="!diff"
        tone="info"
        compact
        :message="t(textKeys.nsarmoireSnapshotDiffSameSelection)"
      />

      <template v-else>
        <section class="nsarmoire-snapshot-diff__block">
          <h3>{{ t(textKeys.nsarmoireSnapshotDiffSummary) }}</h3>

          <AppStatus
            v-if="isProgressWaitingCatalog"
            tone="info"
            compact
            :message="t(textKeys.nsarmoireSnapshotDiffWaitingCatalog)"
          />

          <dl class="nsarmoire-snapshot-diff__progress-rows">
            <div v-if="diff.cabinetProgress.status === 'ready'">
              <dt>{{ t(textKeys.nsarmoireSnapshotDiffCabinetProgress) }}</dt>
              <dd>
                <span>{{ formatProgressValue(diff.cabinetProgress, 'before') }}</span>
                <span class="nsarmoire-snapshot-diff__progress-arrow" aria-hidden="true">→</span>
                <strong>{{ formatProgressValue(diff.cabinetProgress, 'after') }}</strong>
                <span :class="getDeltaClass(getProgressDelta(diff.cabinetProgress))">
                  {{ formatDelta(getProgressDelta(diff.cabinetProgress)) }}
                </span>
              </dd>
            </div>
            <div v-if="diff.glamourSetProgress.status === 'ready'">
              <dt>{{ t(textKeys.nsarmoireSnapshotDiffGlamourSetProgress) }}</dt>
              <dd>
                <span>{{ formatProgressValue(diff.glamourSetProgress, 'before') }}</span>
                <span class="nsarmoire-snapshot-diff__progress-arrow" aria-hidden="true">→</span>
                <strong>{{ formatProgressValue(diff.glamourSetProgress, 'after') }}</strong>
                <span :class="getDeltaClass(getProgressDelta(diff.glamourSetProgress))">
                  {{ formatDelta(getProgressDelta(diff.glamourSetProgress)) }}
                </span>
              </dd>
            </div>
          </dl>

          <div
            v-if="diff.cabinetProgress.addedItemIds.length"
            class="nsarmoire-snapshot-diff__id-list"
          >
            <h4>{{ t(textKeys.nsarmoireSnapshotDiffNewCabinetItems) }}</h4>
            <ul>
              <li v-for="itemId in diff.cabinetProgress.addedItemIds" :key="itemId">
                <img
                  v-if="getItemIconUrl(itemId)"
                  :src="getItemIconUrl(itemId)"
                  alt=""
                  loading="lazy"
                  decoding="async"
                  referrerpolicy="no-referrer"
                />
                <span>{{ getItemName(itemId) }}</span>
              </li>
            </ul>
          </div>

          <div
            v-if="diff.cabinetProgress.removedItemIds.length"
            class="nsarmoire-snapshot-diff__id-list"
          >
            <h4>{{ t(textKeys.nsarmoireSnapshotDiffRemovedCabinetItems) }}</h4>
            <ul>
              <li v-for="itemId in diff.cabinetProgress.removedItemIds" :key="itemId">
                <img
                  v-if="getItemIconUrl(itemId)"
                  :src="getItemIconUrl(itemId)"
                  alt=""
                  loading="lazy"
                  decoding="async"
                  referrerpolicy="no-referrer"
                />
                <span>{{ getItemName(itemId) }}</span>
              </li>
            </ul>
          </div>

          <div
            v-if="diff.glamourSetProgress.addedItemIds.length"
            class="nsarmoire-snapshot-diff__id-list"
          >
            <h4>{{ t(textKeys.nsarmoireSnapshotDiffNewGlamourSets) }}</h4>
            <ul>
              <li v-for="itemId in diff.glamourSetProgress.addedItemIds" :key="itemId">
                <img
                  v-if="getItemIconUrl(itemId)"
                  :src="getItemIconUrl(itemId)"
                  alt=""
                  loading="lazy"
                  decoding="async"
                  referrerpolicy="no-referrer"
                />
                <span>{{ getItemName(itemId) }}</span>
              </li>
            </ul>
          </div>

          <div
            v-if="diff.glamourSetProgress.removedItemIds.length"
            class="nsarmoire-snapshot-diff__id-list"
          >
            <h4>{{ t(textKeys.nsarmoireSnapshotDiffRemovedGlamourSets) }}</h4>
            <ul>
              <li v-for="itemId in diff.glamourSetProgress.removedItemIds" :key="itemId">
                <img
                  v-if="getItemIconUrl(itemId)"
                  :src="getItemIconUrl(itemId)"
                  alt=""
                  loading="lazy"
                  decoding="async"
                  referrerpolicy="no-referrer"
                />
                <span>{{ getItemName(itemId) }}</span>
              </li>
            </ul>
          </div>
        </section>

        <AppStatus
          v-if="!diff.addedEntryCount && !diff.removedEntryCount"
          tone="info"
          compact
          :message="t(textKeys.nsarmoireSnapshotDiffNoChanges)"
        />

        <section v-if="diff.addedByContainer.length" class="nsarmoire-snapshot-diff__block">
          <div class="nsarmoire-snapshot-diff__block-heading">
            <h3>{{ t(textKeys.nsarmoireSnapshotDiffAddedItems) }}</h3>
            <span class="nsarmoire-snapshot-diff__delta nsarmoire-snapshot-diff__delta--added">
              {{ addedSummaryLabel }}
            </span>
          </div>

          <section
            v-for="group in diff.addedByContainer"
            :key="`added-${group.container}`"
            class="nsarmoire-snapshot-diff__container"
          >
            <h4>
              {{ getContainerLabel(group.container) }}
              <span class="nsarmoire-snapshot-diff__container-count">×{{ group.totalQuantity }}</span>
            </h4>
            <ul class="nsarmoire-snapshot-diff__item-list">
              <li v-for="entry in group.entries" :key="getEntryKey(entry)">
                <span class="nsarmoire-snapshot-diff__item-icon" aria-hidden="true">
                  <img
                    v-if="getItemIconUrl(entry.itemId)"
                    :src="getItemIconUrl(entry.itemId)"
                    alt=""
                    loading="lazy"
                    decoding="async"
                    referrerpolicy="no-referrer"
                  />
                </span>
                <span class="nsarmoire-snapshot-diff__item-name">
                  {{ getItemName(entry.itemId) }}
                  <span v-if="entry.hq" class="nsarmoire-snapshot-diff__hq">HQ</span>
                  <span v-if="getEntryDyeLabel(entry)" class="nsarmoire-snapshot-diff__dye">
                    {{ getEntryDyeLabel(entry) }}
                  </span>
                </span>
                <span v-if="entry.quantity > 1" class="nsarmoire-snapshot-diff__quantity">
                  ×{{ entry.quantity }}
                </span>
              </li>
            </ul>
          </section>
        </section>

        <section v-if="diff.removedByContainer.length" class="nsarmoire-snapshot-diff__block">
          <div class="nsarmoire-snapshot-diff__block-heading">
            <h3>{{ t(textKeys.nsarmoireSnapshotDiffRemovedItems) }}</h3>
            <span class="nsarmoire-snapshot-diff__delta nsarmoire-snapshot-diff__delta--removed">
              {{ removedSummaryLabel }}
            </span>
          </div>

          <section
            v-for="group in diff.removedByContainer"
            :key="`removed-${group.container}`"
            class="nsarmoire-snapshot-diff__container"
          >
            <h4>
              {{ getContainerLabel(group.container) }}
              <span class="nsarmoire-snapshot-diff__container-count">×{{ group.totalQuantity }}</span>
            </h4>
            <ul class="nsarmoire-snapshot-diff__item-list">
              <li v-for="entry in group.entries" :key="getEntryKey(entry)">
                <span class="nsarmoire-snapshot-diff__item-icon" aria-hidden="true">
                  <img
                    v-if="getItemIconUrl(entry.itemId)"
                    :src="getItemIconUrl(entry.itemId)"
                    alt=""
                    loading="lazy"
                    decoding="async"
                    referrerpolicy="no-referrer"
                  />
                </span>
                <span class="nsarmoire-snapshot-diff__item-name">
                  {{ getItemName(entry.itemId) }}
                  <span v-if="entry.hq" class="nsarmoire-snapshot-diff__hq">HQ</span>
                  <span v-if="getEntryDyeLabel(entry)" class="nsarmoire-snapshot-diff__dye">
                    {{ getEntryDyeLabel(entry) }}
                  </span>
                </span>
                <span v-if="entry.quantity > 1" class="nsarmoire-snapshot-diff__quantity">
                  ×{{ entry.quantity }}
                </span>
              </li>
            </ul>
          </section>
        </section>
      </template>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, watch } from 'vue'
import AppField from '@/components/AppField.vue'
import AppStatus from '@/components/AppStatus.vue'
import { armoireTextKeys as textKeys } from '@/locales/keys/armoire'
import type {
  ArmoireCatalog,
  ArmoireContainerKind,
  ArmoireSnapshotDiff,
  ArmoireSnapshotDiffEntry,
  ArmoireSnapshotDiffProgressChange
} from '@/lib/armoire/types'
import type { ArmoireSnapshotHistoryStatus } from '@/pages/armoire/composables/useArmoireSnapshotHistory'
import type { ArmoireSnapshotHistoryEntry } from '@/pages/armoire/services/armoireSnapshotStore'
import {
  formatArmoireDyeNames,
  formatArmoireText,
  getArmoireItemIconUrl,
  getArmoireItemName
} from '@/pages/armoire/utils/itemDisplay'
import { useLocale } from '@/stores/locale'

const props = defineProps<{
  historyEntries: readonly ArmoireSnapshotHistoryEntry[]
  status: ArmoireSnapshotHistoryStatus
  error: string | null
  beforeKey: string | null
  afterKey: string | null
  diff: ArmoireSnapshotDiff | null
  catalog: ArmoireCatalog
}>()

const emit = defineEmits<{
  'update:beforeKey': [key: string]
  'update:afterKey': [key: string]
  'ensure-catalogs': [itemIds: number[]]
}>()

const { current, t } = useLocale()

const containerLabelKeys: Record<ArmoireContainerKind, string> = {
  inventory: textKeys.nsarmoireContainerInventory,
  saddlebag: textKeys.nsarmoireContainerSaddlebag,
  retainer: textKeys.nsarmoireContainerRetainer,
  armoury: textKeys.nsarmoireContainerArmoury,
  glamourDresser: textKeys.nsarmoireContainerGlamourDresser,
  armoire: textKeys.nsarmoireContainerArmoire,
  manual: textKeys.nsarmoireContainerManual
}

const historyCountLabel = computed(() =>
  formatArmoireText(t, textKeys.nsarmoireSnapshotDiffHistoryCount, {
    count: props.historyEntries.length
  })
)
const addedSummaryLabel = computed(() =>
  props.diff
    ? formatArmoireText(t, textKeys.nsarmoireSnapshotDiffAddedSummary, {
        count: props.diff.addedTotalQuantity
      })
    : ''
)
const removedSummaryLabel = computed(() =>
  props.diff
    ? formatArmoireText(t, textKeys.nsarmoireSnapshotDiffRemovedSummary, {
        count: props.diff.removedTotalQuantity
      })
    : ''
)
const isProgressWaitingCatalog = computed(
  () =>
    props.diff?.cabinetProgress.status === 'missingCatalog' ||
    props.diff?.glamourSetProgress.status === 'missingCatalog'
)

// diff 用到的收藏柜/套装目录在角色配置分区默认不加载，选中快照后按需补齐。
watch(
  () => [props.beforeKey, props.afterKey] as const,
  ([before, after]) => {
    const itemIds = new Set<number>()

    for (const entry of props.historyEntries) {
      if (entry.key !== before && entry.key !== after) {
        continue
      }

      for (const item of entry.snapshot.items) {
        itemIds.add(item.itemId)
      }
    }

    if (itemIds.size > 0) {
      emit('ensure-catalogs', Array.from(itemIds))
    }
  },
  { immediate: true }
)

function updateSelection(kind: 'before' | 'after', event: Event): void {
  const value = event.target instanceof HTMLSelectElement ? event.target.value : ''

  if (!value) {
    return
  }

  if (kind === 'before') {
    emit('update:beforeKey', value)
  } else {
    emit('update:afterKey', value)
  }
}

function formatDateLabel(value: string): string {
  const date = new Date(value)

  if (Number.isNaN(date.getTime())) {
    return value
  }

  return new Intl.DateTimeFormat(current.value, {
    dateStyle: 'medium',
    timeStyle: 'short'
  }).format(date)
}

function getSnapshotOptionLabel(entry: ArmoireSnapshotHistoryEntry): string {
  const entriesLabel = formatArmoireText(t, textKeys.nsarmoireSnapshotDiffOptionEntries, {
    count: entry.entryCount
  })
  return `${formatDateLabel(entry.generatedAt)} · ${entriesLabel}`
}

function getContainerLabel(container: ArmoireContainerKind): string {
  return t(containerLabelKeys[container])
}

function getItemName(itemId: number): string {
  return getArmoireItemName(props.catalog, itemId, t)
}

function getItemIconUrl(itemId: number): string {
  return getArmoireItemIconUrl(props.catalog, itemId)
}

function getEntryKey(entry: ArmoireSnapshotDiffEntry): string {
  return `${entry.container}-${entry.itemId}-${entry.hq ? 1 : 0}-${entry.dyes.join('/')}`
}

function getEntryDyeLabel(entry: ArmoireSnapshotDiffEntry): string {
  return entry.dyes.some((dyeId) => dyeId > 0)
    ? formatArmoireDyeNames(props.catalog, entry.dyes, t)
    : ''
}

function getProgressDelta(progress: ArmoireSnapshotDiffProgressChange): number {
  return progress.afterCount - progress.beforeCount
}

function formatProgressValue(
  progress: ArmoireSnapshotDiffProgressChange,
  side: 'before' | 'after'
): string {
  return side === 'before'
    ? `${progress.beforeCount}/${progress.beforeTotal}`
    : `${progress.afterCount}/${progress.afterTotal}`
}

function formatDelta(delta: number): string {
  return delta > 0 ? `+${delta}` : String(delta)
}

function getDeltaClass(delta: number): string {
  return [
    'nsarmoire-snapshot-diff__delta',
    delta > 0
      ? 'nsarmoire-snapshot-diff__delta--added'
      : delta < 0
        ? 'nsarmoire-snapshot-diff__delta--removed'
        : ''
  ].join(' ')
}
</script>

<style scoped>
.nsarmoire-snapshot-diff h3,
.nsarmoire-snapshot-diff h4 {
  margin: 0;
  font-family: var(--ns-font-pixel);
  font-weight: 950;
  letter-spacing: 0;
}

.nsarmoire-snapshot-diff h3 {
  font-size: 14px;
}

.nsarmoire-snapshot-diff h4 {
  font-size: 13px;
}

.nsarmoire-snapshot-diff__history-count,
.nsarmoire-snapshot-diff__container-count {
  color: var(--ns-color-text-muted);
  font-size: 12px;
  font-weight: 850;
}

.nsarmoire-snapshot-diff__selectors {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  min-width: 0;
}

.nsarmoire-snapshot-diff__block {
  display: grid;
  min-width: 0;
  gap: 12px;
  padding: 12px;
  border: 2px solid var(--ns-pixel-border-soft);
  background: var(--ns-color-bg-soft);
}

.nsarmoire-snapshot-diff__block-heading {
  display: flex;
  min-width: 0;
  align-items: center;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 8px;
}

.nsarmoire-snapshot-diff__progress-rows {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  margin: 0;
}

.nsarmoire-snapshot-diff__progress-rows div {
  display: grid;
  min-width: 0;
  gap: 5px;
  padding: 10px;
  border: 1px solid var(--ns-color-border);
  background: var(--ns-color-surface);
}

.nsarmoire-snapshot-diff__progress-rows dt,
.nsarmoire-snapshot-diff__progress-rows dd {
  min-width: 0;
  margin: 0;
}

.nsarmoire-snapshot-diff__progress-rows dt {
  color: var(--ns-color-text-muted);
  font-size: 12px;
  font-weight: 800;
}

.nsarmoire-snapshot-diff__progress-rows dd {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  color: var(--ns-color-text);
  font-size: 14px;
  font-weight: 800;
}

.nsarmoire-snapshot-diff__progress-arrow {
  color: var(--ns-color-text-muted);
}

.nsarmoire-snapshot-diff__delta {
  font-size: 12px;
  font-weight: 850;
}

.nsarmoire-snapshot-diff__delta--added {
  color: var(--ns-status-success-text, #1a7f37);
}

.nsarmoire-snapshot-diff__delta--removed {
  color: var(--ns-status-danger-text, #b3261e);
}

.nsarmoire-snapshot-diff__id-list {
  display: grid;
  min-width: 0;
  gap: 6px;
}

.nsarmoire-snapshot-diff__id-list ul {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.nsarmoire-snapshot-diff__id-list li {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
  padding: 3px 7px;
  border: 1px solid var(--ns-color-border);
  background: var(--ns-color-surface);
  font-size: 12px;
  font-weight: 800;
}

.nsarmoire-snapshot-diff__id-list img {
  display: block;
  width: 20px;
  height: 20px;
  object-fit: contain;
}

.nsarmoire-snapshot-diff__container {
  display: grid;
  min-width: 0;
  gap: 8px;
}

.nsarmoire-snapshot-diff__container h4 {
  display: flex;
  align-items: center;
  gap: 6px;
}

.nsarmoire-snapshot-diff__item-list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.nsarmoire-snapshot-diff__item-list li {
  display: grid;
  grid-template-columns: 34px minmax(0, 1fr) auto;
  align-items: center;
  gap: 8px;
  min-width: 0;
  padding: 6px;
  border: 1px solid var(--ns-color-border);
  background: var(--ns-color-surface);
}

.nsarmoire-snapshot-diff__item-icon {
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  border: 1px solid var(--ns-color-border);
  background: var(--ns-pixel-surface);
}

.nsarmoire-snapshot-diff__item-icon img {
  display: block;
  width: 30px;
  height: 30px;
  object-fit: contain;
}

.nsarmoire-snapshot-diff__item-name {
  min-width: 0;
  overflow: hidden;
  color: var(--ns-color-text);
  font-size: 13px;
  font-weight: 850;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.nsarmoire-snapshot-diff__hq {
  margin-left: 4px;
  padding: 1px 4px;
  border: 1px solid var(--ns-color-border-strong);
  font-size: 10px;
  font-weight: 900;
}

.nsarmoire-snapshot-diff__dye {
  margin-left: 4px;
  color: var(--ns-color-text-muted);
  font-size: 11px;
  font-weight: 800;
}

.nsarmoire-snapshot-diff__quantity {
  color: var(--ns-color-text);
  font-size: 13px;
  font-weight: 850;
}

@media (max-width: 720px) {
  .nsarmoire-snapshot-diff__selectors,
  .nsarmoire-snapshot-diff__progress-rows {
    grid-template-columns: 1fr;
  }
}
</style>
