<template>
  <section class="nsarmoire-growth-weapon-panel">
    <AppStatus
      v-if="status === 'error'"
      tone="danger"
      :title="t(textKeys.nsarmoireGrowthWeaponError)"
      :message="error ?? ''"
    >
      <template #actions>
        <AppButton @click="$emit('reload')">
          {{ t(textKeys.nsarmoireGrowthWeaponReload) }}
        </AppButton>
      </template>
    </AppStatus>

    <div v-else-if="status === 'loading'" class="nsarmoire-growth-weapon-panel__loading">
      {{ t(textKeys.nsarmoireGrowthWeaponLoading) }}
    </div>

    <div
      v-else-if="!targetProgress || targetProgress.series.length === 0"
      class="nsarmoire-growth-weapon-panel__empty"
    >
      {{ t(textKeys.nsarmoireGrowthWeaponEmpty) }}
    </div>

    <template v-else>
      <div class="nsarmoire-growth-weapon-panel__summary">
        <span class="nsarmoire-growth-weapon-panel__summary-item">
          {{ t(textKeys.nsarmoireGrowthWeaponStatus) }}:
          {{ achievementStatusLabel }}
        </span>
        <span class="nsarmoire-growth-weapon-panel__summary-item">
          {{ t(textKeys.nsarmoireGrowthWeaponMaterial) }}:
          {{ materialStatusLabel }}
        </span>
        <span class="nsarmoire-growth-weapon-panel__summary-item">
          {{ t(textKeys.nsarmoireGrowthWeaponLineCompleted) }}:
          {{ targetProgress.completedLineCount }}/{{ targetProgress.lineCount }}
        </span>
        <span v-if="targetProgress.unknownLineCount > 0" class="nsarmoire-growth-weapon-panel__summary-item">
          {{ t(textKeys.nsarmoireGrowthWeaponLineUnknown) }}:
          {{ targetProgress.unknownLineCount }}
        </span>
      </div>

      <div class="nsarmoire-growth-weapon-panel__target">
        <span class="nsarmoire-growth-weapon-panel__target-label">
          {{ t(textKeys.nsarmoireGrowthWeaponTarget) }}:
        </span>

        <div class="nsarmoire-growth-weapon-panel__target-row">
          <span class="nsarmoire-growth-weapon-panel__target-caption">
            {{ t(textKeys.nsarmoireGrowthWeaponTargetSeries) }}
          </span>
          <button
            type="button"
            class="nsarmoire-growth-weapon-panel__chip"
            :class="{ 'nsarmoire-growth-weapon-panel__chip--active': isAllSeries }"
            @click="toggleAllSeries"
          >
            {{ t(textKeys.nsarmoireGrowthWeaponTargetAll) }}
          </button>
          <button
            v-for="option in seriesOptions"
            :key="option.id"
            type="button"
            class="nsarmoire-growth-weapon-panel__chip"
            :class="{ 'nsarmoire-growth-weapon-panel__chip--active': seriesSelected(option.id) }"
            @click="toggleSeries(option.id)"
          >
            {{ option.name ?? option.id }}
          </button>
        </div>

        <div class="nsarmoire-growth-weapon-panel__target-row">
          <span class="nsarmoire-growth-weapon-panel__target-caption">
            {{ t(textKeys.nsarmoireGrowthWeaponTargetJob) }}
          </span>
          <button
            type="button"
            class="nsarmoire-growth-weapon-panel__chip"
            :class="{ 'nsarmoire-growth-weapon-panel__chip--active': isAllJobs }"
            @click="toggleAllJobs"
          >
            {{ t(textKeys.nsarmoireGrowthWeaponTargetAll) }}
          </button>
          <button
            v-for="option in jobOptions"
            :key="option.id"
            type="button"
            class="nsarmoire-growth-weapon-panel__chip"
            :class="{ 'nsarmoire-growth-weapon-panel__chip--active': jobSelected(option.id) }"
            @click="toggleJob(option.id)"
          >
            {{ option.name ?? option.id }}
          </button>
        </div>

        <div class="nsarmoire-growth-weapon-panel__target-row">
          <span class="nsarmoire-growth-weapon-panel__target-caption">
            {{ t(textKeys.nsarmoireGrowthWeaponTargetStage) }}
          </span>
          <select
            class="nsarmoire-growth-weapon-panel__stage-select"
            :value="target.stageId ?? ''"
            @change="onStageChange"
          >
            <option value="">
              {{ t(textKeys.nsarmoireGrowthWeaponTargetFinalStage) }}
            </option>
            <option
              v-for="option in stageOptions"
              :key="option.id"
              :value="option.id"
            >
              {{ option.name ?? option.id }}
            </option>
          </select>
        </div>
      </div>

      <div class="nsarmoire-growth-weapon-panel__tally" v-for="seriesProgress in targetProgress.series" :key="seriesProgress.seriesId">
        <h3 class="nsarmoire-growth-weapon-panel__tally-title">
          {{ seriesProgress.name ?? seriesProgress.seriesId }}
        </h3>
        <table class="nsarmoire-growth-weapon-panel__tally-table">
          <thead>
            <tr>
              <th>{{ t(textKeys.nsarmoireGrowthWeaponStage) }}</th>
              <th>{{ t(textKeys.nsarmoireGrowthWeaponStageCompleted) }}</th>
              <th>{{ t(textKeys.nsarmoireGrowthWeaponStageNext) }}</th>
              <th>{{ t(textKeys.nsarmoireGrowthWeaponStageLocked) }}</th>
              <th>{{ t(textKeys.nsarmoireGrowthWeaponStageUnknown) }}</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="tally in seriesProgress.stageTallies"
              :key="tally.stageId"
              class="nsarmoire-growth-weapon-panel__tally-row"
              :class="{ 'nsarmoire-growth-weapon-panel__tally-row--target': tally.stageId === target.stageId }"
              @click="selectStageRow(tally.stageId)"
            >
              <td>{{ tally.name ?? tally.stageId }}</td>
              <td>{{ tally.completed }}</td>
              <td>{{ tally.next }}</td>
              <td>{{ tally.locked }}</td>
              <td>{{ tally.unknown }}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div
        v-for="seriesProgress in progress?.series ?? []"
        :key="seriesProgress.seriesId"
        class="nsarmoire-growth-weapon-panel__series"
      >
        <h3 class="nsarmoire-growth-weapon-panel__series-title">
          {{ seriesProgress.name ?? seriesProgress.seriesId }}
        </h3>

        <div
          v-for="lineProgress in seriesProgress.weaponLines"
          :key="lineProgress.lineId"
          class="nsarmoire-growth-weapon-panel__line"
        >
          <h4 class="nsarmoire-growth-weapon-panel__line-title">
            {{ lineProgress.name ?? lineProgress.lineId }}
          </h4>

          <ol class="nsarmoire-growth-weapon-panel__stages">
            <li
              v-for="stageProgress in lineProgress.stages"
              :key="stageProgress.stageId"
              class="nsarmoire-growth-weapon-panel__stage"
            >
              <span class="nsarmoire-growth-weapon-panel__stage-head">
                <span
                  class="nsarmoire-growth-weapon-panel__stage-badge"
                  :class="`nsarmoire-growth-weapon-panel__stage-badge--${stageProgress.status}`"
                >
                  {{ stageStatusLabel(stageProgress.status) }}
                </span>
                <span class="nsarmoire-growth-weapon-panel__stage-name">
                  {{ t(textKeys.nsarmoireGrowthWeaponStage) }}
                  {{ stageProgress.order }}
                </span>
              </span>

              <div
                v-if="stageProgress.ownedItemIds.length > 0"
                class="nsarmoire-growth-weapon-panel__owned"
              >
                {{ t(textKeys.nsarmoireGrowthWeaponOwned) }}:
                {{ stageProgress.ownedItemIds.join(', ') }}
              </div>
            </li>
          </ol>
        </div>
      </div>

      <div v-if="targetProgress.materials.length > 0" class="nsarmoire-growth-weapon-panel__materials">
        <h3 class="nsarmoire-growth-weapon-panel__materials-title">
          {{ t(textKeys.nsarmoireGrowthWeaponMaterials) }}
          <span v-if="targetProgress.materialsReady" class="nsarmoire-growth-weapon-panel__materials-deficit">
            {{ t(textKeys.nsarmoireGrowthWeaponDeficitTotal) }}:
            {{ definiteDeficitTotal }}
          </span>
        </h3>
        <dl class="nsarmoire-growth-weapon-panel__material-list">
          <div
            v-for="material in targetProgress.materials"
            :key="material.itemId"
            class="nsarmoire-growth-weapon-panel__material"
          >
            <dt>{{ material.itemId }}</dt>
            <dd>
              <template v-if="material.status === 'ready'">
                {{ t(textKeys.nsarmoireGrowthWeaponRequired) }} {{ material.requiredQuantity }}
                /
                {{ t(textKeys.nsarmoireGrowthWeaponOwnedCount) }} {{ material.ownedQuantity }}
                /
                {{ t(textKeys.nsarmoireGrowthWeaponMissing) }}
                {{ material.missingQuantity ?? 0 }}
              </template>
              <template v-else>
                {{ t(textKeys.nsarmoireGrowthWeaponRequired) }} {{ material.requiredQuantity }}
                /
                {{ t(textKeys.nsarmoireGrowthWeaponOwnedCount) }} {{ material.ownedQuantity }}
                /
                {{ t(textKeys.nsarmoireGrowthWeaponMaterialsUnknown) }}
              </template>
            </dd>
          </div>
        </dl>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import AppButton from '@/components/AppButton.vue'
import AppStatus from '@/components/AppStatus.vue'
import type { ArmoireGrowthWeaponTarget } from '@/lib/armoire/types'
import type {
  ArmoireGrowthWeaponProgress,
  ArmoireGrowthWeaponTargetProgress,
  ArmoireGrowthWeaponStageStatus
} from '@/lib/armoire/types'
import { armoireTextKeys as textKeys } from '@/locales/keys/armoire'
import { useLocale } from '@/stores/locale'
import type {
  GrowthWeaponCatalogStatus,
  GrowthWeaponTargetOption
} from '@/pages/armoire/composables/useArmoireGrowthWeaponCatalog'

const props = defineProps<{
  progress: ArmoireGrowthWeaponProgress | null
  target: ArmoireGrowthWeaponTarget
  targetProgress: ArmoireGrowthWeaponTargetProgress | null
  seriesOptions: GrowthWeaponTargetOption[]
  jobOptions: GrowthWeaponTargetOption[]
  stageOptions: GrowthWeaponTargetOption[]
  status: GrowthWeaponCatalogStatus
  error: string | null
}>()

const emit = defineEmits<{
  reload: []
  'target-change': [target: ArmoireGrowthWeaponTarget]
}>()

const { t } = useLocale()

const isAllSeries = computed(() => props.target.seriesIds.length === 0)
const isAllJobs = computed(() => props.target.jobIds.length === 0)

function seriesSelected(id: string): boolean {
  return isAllSeries.value || props.target.seriesIds.includes(id)
}
function jobSelected(id: string): boolean {
  return isAllJobs.value || props.target.jobIds.includes(id)
}

function toggleAllSeries(): void {
  emit('target-change', { ...props.target, seriesIds: [] })
}
function toggleAllJobs(): void {
  emit('target-change', { ...props.target, jobIds: [] })
}
function toggleSeries(id: string): void {
  const current = isAllSeries.value ? props.seriesOptions.map((option) => option.id) : [...props.target.seriesIds]
  const next = current.includes(id) ? current.filter((item) => item !== id) : [...current, id]
  emit('target-change', { ...props.target, seriesIds: next })
}
function toggleJob(id: string): void {
  const current = isAllJobs.value ? props.jobOptions.map((option) => option.id) : [...props.target.jobIds]
  const next = current.includes(id) ? current.filter((item) => item !== id) : [...current, id]
  emit('target-change', { ...props.target, jobIds: next })
}

function onStageChange(event: Event): void {
  const value = (event.target as HTMLSelectElement).value
  emit('target-change', { ...props.target, stageId: value || undefined })
}
function selectStageRow(stageId: string): void {
  emit('target-change', { ...props.target, stageId })
}

const definiteDeficitTotal = computed(() => {
  if (!props.targetProgress?.materialsReady) {
    return null
  }
  return props.targetProgress.materials.reduce(
    (sum, material) => sum + (material.missingQuantity ?? 0),
    0
  )
})

const achievementStatusLabel = computed(() => {
  const status = props.targetProgress?.achievementStatus ?? 'unavailable'
  if (status === 'ready') {
    return t(textKeys.nsarmoireGrowthWeaponStageCompleted)
  }
  if (status === 'partial') {
    return t(textKeys.nsarmoireGrowthWeaponStageUnknown)
  }
  return t(textKeys.nsarmoireGrowthWeaponUnknownUnavailable)
})

const materialStatusLabel = computed(() => {
  const status = props.targetProgress?.materialStatus ?? 'unavailable'
  if (status === 'ready') {
    return t(textKeys.nsarmoireGrowthWeaponStageCompleted)
  }
  if (status === 'partial') {
    return t(textKeys.nsarmoireGrowthWeaponUnknownScan)
  }
  return t(textKeys.nsarmoireGrowthWeaponUnknownMaterial)
})

function stageStatusLabel(status: ArmoireGrowthWeaponStageStatus): string {
  switch (status) {
    case 'completed':
      return t(textKeys.nsarmoireGrowthWeaponStageCompleted)
    case 'next':
      return t(textKeys.nsarmoireGrowthWeaponStageNext)
    case 'locked':
      return t(textKeys.nsarmoireGrowthWeaponStageLocked)
    default:
      return t(textKeys.nsarmoireGrowthWeaponStageUnknown)
  }
}
</script>

<style scoped>
.nsarmoire-growth-weapon-panel {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.nsarmoire-growth-weapon-panel__loading,
.nsarmoire-growth-weapon-panel__empty {
  padding: 1rem 0;
  opacity: 0.7;
}

.nsarmoire-growth-weapon-panel__summary {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem 1rem;
  font-size: 0.9em;
}

.nsarmoire-growth-weapon-panel__target {
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
  border: 1px solid var(--ns-border-weak, rgba(128, 128, 128, 0.35));
  padding: 0.5rem 0.625rem;
}

.nsarmoire-growth-weapon-panel__target-label,
.nsarmoire-growth-weapon-panel__target-caption {
  font-size: 0.9em;
  opacity: 0.85;
}

.nsarmoire-growth-weapon-panel__target-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.375rem;
}

.nsarmoire-growth-weapon-panel__chip {
  border: 1px solid currentColor;
  background: transparent;
  color: inherit;
  padding: 0.15rem 0.5rem;
  font-size: 0.85em;
  border-radius: 3px;
  cursor: pointer;
}

.nsarmoire-growth-weapon-panel__chip--active {
  background: rgba(63, 155, 80, 0.2);
  border-color: #3f9b50;
}

.nsarmoire-growth-weapon-panel__stage-select {
  font-size: 0.9em;
}

.nsarmoire-growth-weapon-panel__tally {
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
}

.nsarmoire-growth-weapon-panel__tally-title {
  margin: 0.25rem 0 0;
  font-size: 1.05em;
}

.nsarmoire-growth-weapon-panel__tally-table {
  border-collapse: collapse;
  font-size: 0.9em;
}

.nsarmoire-growth-weapon-panel__tally-table th,
.nsarmoire-growth-weapon-panel__tally-table td {
  border: 1px solid var(--ns-border-weak, rgba(128, 128, 128, 0.35));
  padding: 0.25rem 0.625rem;
  text-align: center;
}

.nsarmoire-growth-weapon-panel__tally-table th:first-child,
.nsarmoire-growth-weapon-panel__tally-table td:first-child {
  text-align: left;
}

.nsarmoire-growth-weapon-panel__tally-row {
  cursor: pointer;
}

.nsarmoire-growth-weapon-panel__tally-row--target {
  background: rgba(184, 134, 11, 0.15);
}

.nsarmoire-growth-weapon-panel__materials {
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
}

.nsarmoire-growth-weapon-panel__series {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.nsarmoire-growth-weapon-panel__series-title {
  margin: 0.5rem 0 0;
  font-size: 1.05em;
}

.nsarmoire-growth-weapon-panel__line {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding-left: 0.75rem;
}

.nsarmoire-growth-weapon-panel__line-title {
  margin: 0;
  font-size: 0.95em;
  opacity: 0.85;
}

.nsarmoire-growth-weapon-panel__stages {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
}

.nsarmoire-growth-weapon-panel__stage {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  padding: 0.375rem 0.5rem;
  border-left: 2px solid var(--ns-border-weak, rgba(128, 128, 128, 0.35));
}

.nsarmoire-growth-weapon-panel__stage-head {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.nsarmoire-growth-weapon-panel__stage-badge {
  display: inline-block;
  padding: 0.1rem 0.45rem;
  font-size: 0.8em;
  border: 1px solid currentColor;
  border-radius: 2px;
}

.nsarmoire-growth-weapon-panel__stage-badge--completed {
  color: #3f9b50;
}

.nsarmoire-growth-weapon-panel__stage-badge--next {
  color: #b8860b;
}

.nsarmoire-growth-weapon-panel__stage-badge--locked {
  color: #777;
}

.nsarmoire-growth-weapon-panel__stage-badge--unknown {
  color: #c77;
}

.nsarmoire-growth-weapon-panel__owned {
  font-size: 0.85em;
  opacity: 0.85;
}

.nsarmoire-growth-weapon-panel__materials-title {
  margin: 0.5rem 0 0;
  font-size: 1em;
}

.nsarmoire-growth-weapon-panel__materials-deficit {
  font-size: 0.85em;
  opacity: 0.85;
}

.nsarmoire-growth-weapon-panel__material-list {
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.nsarmoire-growth-weapon-panel__material {
  display: flex;
  gap: 0.5rem;
  font-size: 0.9em;
}

.nsarmoire-growth-weapon-panel__material dt {
  font-weight: bold;
  min-width: 4.5em;
}
</style>
