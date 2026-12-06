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
    <div
      class="pointer-events-none absolute bottom-3 left-3 flex flex-col items-start gap-2"
    >
      <StatusLine :status="status" />
      <p
        v-if="mode === 'move'"
        class="rounded-md border border-border bg-background/80 px-3 py-1.5 text-sm text-muted-foreground backdrop-blur"
      >
        Hold <kbd class="text-foreground">Shift</kbd> to move along one axis,
        including up and down
      </p>
    </div>
  </main>
</template>
