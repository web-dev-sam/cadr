<script setup lang="ts">
import { useTemplateRef } from 'vue'

import type { Id } from '../document/types'
import LayersPanel from './LayersPanel.vue'
import ModeSwitch from './ModeSwitch.vue'
import StatusLine from './StatusLine.vue'
import { useDocument } from './composables/useDocument'
import { useEditMode } from './composables/useEditMode'
import { useKernelMeshes } from './composables/useKernelMeshes'
import { useLayers } from './composables/useLayers'
import { useViewport } from './composables/useViewport'

const { doc, run, undo, redo } = useDocument()
// Edit mode only calls the viewport on a key or click, once the viewport exists.
const edit = useEditMode({
  startMove: () => viewport.startMove(),
  cancelMove: () => viewport.cancelMove(),
  focusAll: showAll,
})
const { mode } = edit
// A change to the document ends a move in progress first, so the moving copy never goes stale.
const layers = useLayers({
  doc,
  canEdit: () => mode.value !== 'view',
  run: command => {
    edit.stopMoving()
    run(command)
  },
  undo: () => {
    edit.stopMoving()
    undo()
  },
  redo: () => {
    edit.stopMoving()
    redo()
  },
})
const { selection } = layers
const { meshes, status } = useKernelMeshes(doc)
const canvasRef = useTemplateRef<HTMLCanvasElement>('canvas')
const viewport = useViewport({
  canvas: canvasRef,
  doc,
  meshes,
  selection,
  isSelectionShown: () => mode.value !== 'view',
  onPick: id => layers.selectLayer(id),
  onMove: (ids, offset) => {
    edit.recordPlace()
    run({ type: 'move', payload: { ids, offset } })
  },
})

function showAll() {
  viewport.focusAll()
  layers.selectLayer(undefined)
}

function chooseLayer(id: Id, isAdding: boolean) {
  layers.selectLayer(id, isAdding)
  if (!isAdding) viewport.focusLayer(id)
}
</script>

<template>
  <main class="flex h-dvh overflow-hidden">
    <LayersPanel
      class="w-60 shrink-0"
      :doc="doc"
      :selection="selection"
      :can-edit="mode !== 'view'"
      @select="chooseLayer"
      @rename="layers.renameLayer"
      @set-hidden="layers.setHidden"
      @reorder="layers.reorderLayers"
    />
    <div class="relative min-w-0 flex-1">
      <canvas
        ref="canvas"
        class="absolute inset-0 block size-full touch-none select-none"
      />
      <ModeSwitch
        class="absolute top-3 left-3"
        :mode="mode"
        :can-move="selection.length > 0"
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
    </div>
  </main>
</template>
