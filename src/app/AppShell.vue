<script setup lang="ts">
import { useTemplateRef } from 'vue'

import StatusLine from './StatusLine.vue'
import { useKernelBox } from './composables/useKernelBox'
import { useViewport } from './composables/useViewport'

const { mesh, status } = useKernelBox()
const canvasRef = useTemplateRef<HTMLCanvasElement>('canvas')
useViewport(canvasRef, mesh)
</script>

<template>
  <main class="relative h-dvh overflow-hidden">
    <canvas ref="canvas" class="absolute inset-0 block size-full" />
    <StatusLine :status="status" class="absolute bottom-3 left-3" />
  </main>
</template>
