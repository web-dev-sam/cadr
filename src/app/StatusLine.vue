<script setup lang="ts">
import { computed } from 'vue'

import type { SceneStatus } from './composables/useTestScene'

const props = defineProps<{ status: SceneStatus }>()

const message = computed(() => {
  const status = props.status
  if (status.phase === 'loading') return 'Loading the geometry kernel…'
  if (status.phase === 'building') return 'Building the test scene…'
  if (status.phase === 'failed')
    return `The geometry kernel failed: ${status.message}`
  return undefined
})
</script>

<template>
  <p
    v-if="message !== undefined"
    class="rounded-md border border-border bg-background/80 px-3 py-1.5 text-sm backdrop-blur"
    :class="status.phase === 'failed' ? 'text-destructive' : 'text-foreground'"
  >
    {{ message }}
  </p>
</template>
