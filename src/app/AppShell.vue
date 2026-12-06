<script setup lang="ts">
import { useTemplateRef } from 'vue'

import ModeSwitch from './ModeSwitch.vue'
import StatusLine from './StatusLine.vue'
import { useEditMode } from './composables/useEditMode'
import { useTestScene } from './composables/useTestScene'
import { useViewport } from './composables/useViewport'

const { meshes, status } = useTestScene()
// Edit mode only calls the viewport on a key or click, once the viewport exists.
const edit = useEditMode({
  startMove: () => viewport.startMove(),
  cancelMove: () => viewport.cancelMove(),
  focusAll: () => viewport.focusAll(),
})
const { mode, hasFocusedShape } = edit
const canvasRef = useTemplateRef<HTMLCanvasElement>('canvas')
const viewport = useViewport({
  canvas: canvasRef,
  meshes,
  isFocusShown: () => mode.value !== 'view',
  onFocus: edit.recordFocus,
  onPlace: edit.recordPlace,
})
</script>

<template>
  <main class="relative h-dvh overflow-hidden">
    <canvas
      ref="canvas"
      class="absolute inset-0 block size-full touch-none select-none"
    />
    <ModeSwitch
      class="absolute top-3 left-3"
      :mode="mode"
      :can-move="hasFocusedShape"
      @choose="edit.chooseMode"
      @move="edit.startMoving"
    />
    <StatusLine
      class="pointer-events-none absolute bottom-3 left-3"
      :status="status"
    />
  </main>
</template>
