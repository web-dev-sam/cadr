<script setup lang="ts">
import { useTemplateRef } from 'vue'

import HintLine from './HintLine.vue'
import StatusLine from './StatusLine.vue'
import { useTestScene } from './composables/useTestScene'
import { useViewport } from './composables/useViewport'

const { meshes, status } = useTestScene()
const canvasRef = useTemplateRef<HTMLCanvasElement>('canvas')
useViewport({ canvas: canvasRef, meshes })
</script>

<template>
  <main class="relative h-dvh overflow-hidden">
    <canvas
      ref="canvas"
      class="absolute inset-0 block size-full touch-none select-none"
    />
    <div
      class="pointer-events-none absolute bottom-3 left-3 flex flex-col items-start gap-2"
    >
      <StatusLine :status="status" />
      <HintLine />
    </div>
  </main>
</template>
