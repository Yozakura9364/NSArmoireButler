<template>
  <a href="#main-content" class="app-skip-link ns-sr-only ns-sr-only--focusable">
    {{ t(textKeys.skipToMainContent) }}
  </a>
  <div id="main-content">
    <router-view />
  </div>
</template>

<script setup lang="ts">
import { coreTextKeys as textKeys } from '@/locales/keys/core'
import { useLocale } from '@/stores/locale'

const { initLocale, t } = useLocale()

document.documentElement.setAttribute('data-armoire-local-app', '')
initLocale()
</script>

<style>
.app-skip-link {
  position: absolute;
  top: -100%;
  left: 8px;
  z-index: 3000;
  padding: 8px 16px;
  border: 2px solid var(--ns-pixel-border);
  background: var(--ns-color-surface-solid);
  color: var(--ns-color-text);
  font-family: var(--ns-font-ui);
  font-size: 14px;
  font-weight: 800;
}

.app-skip-link:focus {
  top: 8px;
}
</style>
