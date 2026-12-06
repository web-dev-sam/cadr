<script setup lang="ts">
import { computed } from 'vue'

import type { KernelStatus } from './composables/useKernelBox'

const props = defineProps<{ status: KernelStatus }>()

const message = computed(() => {
  const status = props.status
  switch (status.phase) {
    case 'loading':
      return 'Loading the geometry kernel…'
    case 'building':
      return `Kernel loaded in ${formatSeconds(status.loadSeconds)}. Building the box…`
    case 'shown':
      return `Kernel ${formatSeconds(status.loadSeconds)} · box ${formatSeconds(status.buildSeconds)} · on screen ${formatSeconds(status.pageSeconds)} after page load`
  }
  return `The geometry kernel failed: ${status.message}`
})

function formatSeconds(seconds: number) {
  return `${seconds.toFixed(2)} s`
}
</script>

<template>
  <div
    class="flex flex-col gap-0.5 rounded-md border border-border bg-background/80 px-3 py-1.5 text-sm backdrop-blur"
  >
    <p
      :class="
        status.phase === 'failed' ? 'text-destructive' : 'text-foreground'
      "
    >
      {{ message }}
    </p>
    <p class="text-muted-foreground">
      Left-drag orbit · right-drag pan · scroll zoom
    </p>
  </div>
</template>
