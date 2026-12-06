<script setup lang="ts">
import { nextTick, shallowRef, useTemplateRef } from 'vue'

import type { Command } from '../document/commands'
import type { Id, Primitive, Vec3 } from '../document/types'
import type { Inspected } from '../viewport/createViewport'
import InspectBox from './InspectBox.vue'
import type { LayerAction } from './LayerMenu.vue'
import LayersPanel from './LayersPanel.vue'
import StatusLine from './StatusLine.vue'
import Toolbar from './Toolbar.vue'
import { useDocument } from './composables/useDocument'
import { useEditMode } from './composables/useEditMode'
import { useKernelMeshes } from './composables/useKernelMeshes'
import { useLayers } from './composables/useLayers'
import { useViewport } from './composables/useViewport'
import PropertyPane from './properties/PropertyPane.vue'

const { doc, run, previewCommand, undo, redo } = useDocument()
// Edit mode only calls the viewport on a key or click, once the viewport exists.
const edit = useEditMode({
  startMove: () => viewport.startMove(),
  cancelMove: () => viewport.cancelMove(),
  focusAll: showAll,
})
const { mode } = edit
const layers = useLayers({
  doc,
  canEdit: () => mode.value !== 'view',
  run: change,
  undo: () => {
    edit.stopMoving()
    undo()
  },
  redo: () => {
    edit.stopMoving()
    redo()
  },
})
const { selection, hasClipboard } = layers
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
    moveOffset.value = undefined
    run({ type: 'move', payload: { ids, offset } })
  },
  onMovePreview: offset => {
    moveOffset.value = offset
  },
  onInspect: shown => {
    inspected.value = shown
  },
})

const moveOffset = shallowRef<Vec3>()
const inspected = shallowRef<Inspected>()
const layerActions: Record<LayerAction, () => void> = {
  group: layers.groupSelection,
  ungroup: layers.ungroupSelection,
  copy: layers.copySelection,
  paste: layers.pasteClipboard,
}

// A change to the document ends a move in progress first, so the moving copy never goes stale.
function change(command: Command) {
  edit.stopMoving()
  run(command)
}

function showAll() {
  viewport.focusAll()
  layers.selectLayer(undefined)
}

function chooseLayer(id: Id, isAdding: boolean) {
  layers.selectLayer(id, isAdding)
  if (!isAdding) viewport.focusLayer(id)
}

function addShape(primitive: Primitive) {
  const anchor = viewport.findDropPoint()
  if (anchor === undefined) return
  const id = crypto.randomUUID()
  change({ type: 'add', payload: { id, primitive, anchor } })
  layers.selectLayer(id)
}

function changeProperty(command: Command) {
  change(command)
  void followPosition(command)
}

function previewProperty(command: Command | undefined) {
  previewCommand(command)
  void followPosition(command)
}

// A typed or dragged position moves the shape at once, so the camera goes along, as it does after
// a move; it waits a tick for the viewport to show the new document. Undefined is a cancelled drag.
async function followPosition(command: Command | undefined) {
  if (command !== undefined && command.type !== 'setPosition') return
  await nextTick()
  viewport.followSelection()
}
</script>

<template>
  <main class="flex h-dvh overflow-hidden">
    <LayersPanel
      class="w-60 shrink-0"
      :doc="doc"
      :selection="selection"
      :can-edit="mode !== 'view'"
      :can-paste="hasClipboard"
      @select="chooseLayer"
      @rename="layers.renameLayer"
      @set-hidden="layers.setHidden"
      @reorder="layers.reorderLayers"
      @act="action => layerActions[action]()"
      @hover="viewport.showHovered"
    />
    <div class="relative min-w-0 flex-1">
      <canvas
        ref="canvas"
        class="absolute inset-0 block size-full touch-none select-none"
      />
      <Toolbar
        class="absolute top-3 left-3"
        :mode="mode"
        :can-move="selection.length > 0"
        @choose="edit.chooseMode"
        @move="edit.startMoving"
        @add="addShape"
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
      <InspectBox
        v-if="inspected !== undefined"
        :doc="doc"
        :inspected="inspected"
      />
    </div>
    <PropertyPane
      class="w-72 shrink-0"
      :doc="doc"
      :selection="selection"
      :move-offset="mode === 'move' ? moveOffset : undefined"
      :can-edit="mode !== 'view'"
      @change="changeProperty"
      @preview="previewProperty"
      @show-axis="viewport.showAxis"
    />
  </main>
</template>
