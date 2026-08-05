<template>
  <main class="ns-page nsarmoire-local-page">
    <section class="nsarmoire-local-workspace">
      <NSArmoireWorkspace />
    </section>
  </main>
</template>

<script setup lang="ts">
import { armoireUiMessages } from '@/locales/modules/armoire'
import NSArmoireWorkspace from '@/pages/armoire/components/NSArmoireWorkspace.vue'
import { loadMessages } from '@/stores/locale'

loadMessages(armoireUiMessages)
</script>

<style scoped>
.nsarmoire-local-page {
  min-height: 100vh;
  padding: 0;
}

.nsarmoire-local-workspace {
  height: 100vh;
}
</style>
