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
      v-else-if="!progress || progress.series.length === 0"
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
      </div>

      <div
        v-for="seriesProgress in progress.series"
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

              <div
                v-if="stageProgress.status === 'unknown'"
                class="nsarmoire-growth-weapon-panel__unknown-reason"
              >
                {{ t(textKeys.nsarmoireGrowthWeaponUnknownReason) }}:
                {{ unknownReasonLabel }}
              </div>
            </li>
          </ol>
        </div>
      </div>

      <div
        v-if="progress.materials.length > 0"
        class="nsarmoire-growth-weapon-panel__materials"
      >
        <h3 class="nsarmoire-growth-weapon-panel__materials-title">
          {{ t(textKeys.nsarmoireGrowthWeaponMaterials) }}
        </h3>
        <dl class="nsarmoire-growth-weapon-panel__material-list">
          <div
            v-for="material in progress.materials"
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
                {{ t(textKeys.nsarmoireGrowthWeaponUnknownMaterial) }}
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
import type { ArmoireGrowthWeaponProgress } from '@/lib/armoire/types'
import type { ArmoireGrowthWeaponStageStatus } from '@/lib/armoire/types'
import { armoireTextKeys as textKeys } from '@/locales/keys/armoire'
import { useLocale } from '@/stores/locale'
import type { GrowthWeaponCatalogStatus } from '@/pages/armoire/composables/useArmoireGrowthWeaponCatalog'

const props = defineProps<{
  progress: ArmoireGrowthWeaponProgress | null
  status: GrowthWeaponCatalogStatus
  error: string | null
}>()

defineEmits<{
  reload: []
}>()

const { t } = useLocale()

const achievementStatusLabel = computed(() => {
  const status = props.progress?.achievementStatus ?? 'unavailable'
  if (status === 'ready') {
    return t(textKeys.nsarmoireGrowthWeaponStageCompleted)
  }
  if (status === 'partial') {
    return t(textKeys.nsarmoireGrowthWeaponStageUnknown)
  }
  return t(textKeys.nsarmoireGrowthWeaponUnknownUnavailable)
})

const materialStatusLabel = computed(() => {
  const status = props.progress?.materialStatus ?? 'unavailable'
  if (status === 'ready') {
    return t(textKeys.nsarmoireGrowthWeaponStageCompleted)
  }
  if (status === 'partial') {
    return t(textKeys.nsarmoireGrowthWeaponUnknownScan)
  }
  return t(textKeys.nsarmoireGrowthWeaponUnknownMaterial)
})

const unknownReasonLabel = computed(() => {
  const achievementStatus = props.progress?.achievementStatus ?? 'unavailable'
  if (achievementStatus === 'unavailable') {
    return t(textKeys.nsarmoireGrowthWeaponUnknownAchievement)
  }
  if (achievementStatus === 'partial') {
    return t(textKeys.nsarmoireGrowthWeaponUnknownScan)
  }
  return t(textKeys.nsarmoireGrowthWeaponUnknownUnavailable)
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

.nsarmoire-growth-weapon-panel__owned,
.nsarmoire-growth-weapon-panel__unknown-reason {
  font-size: 0.85em;
  opacity: 0.85;
}

.nsarmoire-growth-weapon-panel__materials {
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
}

.nsarmoire-growth-weapon-panel__materials-title {
  margin: 0.5rem 0 0;
  font-size: 1em;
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
