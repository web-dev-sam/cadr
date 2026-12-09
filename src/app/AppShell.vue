<script setup lang="ts">
import { nextTick, shallowRef, useTemplateRef } from 'vue'

import type { Command } from '../document/commands'
import { renewIds } from '../document/commands'
import type { Id, Primitive, Vec3 } from '../document/types'
import type { Template } from '../templates/templates'
import type { Inspected } from '../viewport/createViewport'
import InspectBox from './InspectBox.vue'
import type { LayerAction } from './LayerMenu.vue'
import LayersPanel from './LayersPanel.vue'
import StatusLine from './StatusLine.vue'
import { useEditMode } from './composables/useEditMode'
import { useKernelMeshes } from './composables/useKernelMeshes'
import { useLayers } from './composables/useLayers'
import { useViewport } from './composables/useViewport'
import DocumentMenu from './documents/DocumentMenu.vue'
import { useDocuments } from './documents/useDocuments'
import PrintPanel from './print/PrintPanel.vue'
import { usePrint } from './print/usePrint'
import PropertyPane from './properties/PropertyPane.vue'
import Toolbar from './toolbar/Toolbar.vue'

const documents = useDocuments()
const { doc, entries, openId, run, previewCommand, undo, redo } = documents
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
const { meshes, status, buildPrint } = useKernelMeshes(doc)
const print = usePrint({ doc, buildPrint })
const { printer } = print
const canvasRef = useTemplateRef<HTMLCanvasElement>('canvas')
const viewport = useViewport({
  canvas: canvasRef,
  doc,
  meshes,
  selection,
  isEditing: () => mode.value !== 'view',
  bed: () => printer.value.bed,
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
  onOffBed: ids => {
    offBed.value = ids
  },
})

const moveOffset = shallowRef<Vec3>()
const inspected = shallowRef<Inspected>()
const offBed = shallowRef<Id[]>([])
const layerActions: Record<LayerAction, () => void> = {
  group: layers.groupSelection,
  ungroup: layers.ungroupSelection,
  copy: layers.copySelection,
  paste: layers.pasteClipboard,
  delete: layers.deleteSelection,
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

// Another document drops the selection and a move in progress, and the camera frames it.
function switchDocument(action: () => void) {
  edit.stopMoving()
  layers.selectLayer(undefined)
  action()
  void viewport.focusAllWhenShown()
}

function removeDocument(id: Id) {
  if (id === openId.value) switchDocument(() => documents.remove(id))
  else documents.remove(id)
}

function addShape(primitive: Primitive) {
  const id = crypto.randomUUID()
  change({ type: 'add', payload: { id, primitive, anchor: [0, 0, 0] } })
  layers.selectLayer(id)
  viewport.focusLayer(id)
}

function addTemplate(template: Template) {
  const clip = renewIds(template.create(), () => crypto.randomUUID())
  change({ type: 'paste', payload: { clip, parent: undefined } })
  const [id] = clip.root
  if (id === undefined) return
  layers.selectLayer(id)
  viewport.focusLayer(id)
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
  const isPosition =
    command === undefined ||
    command.type === 'setPosition' ||
    (command.type === 'setFormula' &&
      ['x', 'y', 'z'].includes(command.payload.field))
  if (!isPosition) return
  await nextTick()
  viewport.followSelection()
}
</script>

<template>
  <main class="flex h-dvh overflow-hidden">
    <aside class="flex w-60 shrink-0 flex-col border-r border-border">
      <DocumentMenu
        :documents="entries"
        :open-id="openId"
        @open="id => switchDocument(() => documents.open(id))"
        @create="switchDocument(documents.create)"
        @copy="switchDocument(documents.copy)"
        @rename="documents.rename"
        @remove="removeDocument"
        @export="documents.exportAll"
        @import="
          imported => switchDocument(() => documents.importAll(imported))
        "
      />
      <LayersPanel
        class="min-h-0 flex-1"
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
    </aside>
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
        @add-template="addTemplate"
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
        <p
          v-if="offBed.length > 0"
          class="rounded-md border border-border bg-background/80 px-3 py-1.5 text-sm text-destructive backdrop-blur"
        >
          {{
            offBed.length === 1
              ? '1 shape reaches past the bed'
              : `${offBed.length} shapes reach past the bed`
          }}
        </p>
      </div>
      <PrintPanel
        class="absolute right-3 bottom-3"
        :printer="printer"
        :exporting="print.exporting.value"
        :can-export="print.canExport.value"
        @choose-printer="chosen => (printer = chosen)"
        @export="print.exportPlate"
      />
      <p
        v-if="print.failure.value !== undefined"
        role="alert"
        class="absolute right-3 bottom-16 rounded-md border border-border bg-background/80 px-3 py-1.5 text-sm text-destructive backdrop-blur"
      >
        {{ print.failure.value }}
      </p>
      <InspectBox
        v-if="inspected !== undefined"
        :doc="doc"
        :inspected="inspected"
      />
    </div>
    <PropertyPane
      class="w-80 shrink-0"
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
