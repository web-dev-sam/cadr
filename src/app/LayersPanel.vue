<script setup lang="ts">
import { computed, shallowRef } from 'vue'

import type { DropPlace } from '../document/commands'
import { checkLayerName } from '../document/formulas/names'
import { listWithin } from '../document/tree'
import type { Doc, Id, Layer } from '../document/types'
import LayerMenu from './LayerMenu.vue'
import type { LayerAction } from './LayerMenu.vue'
import LayerRow from './LayerRow.vue'

type Row = { layer: Layer; depth: number; isDimmed: boolean }

const props = defineProps<{
  doc: Doc
  selection: readonly Id[]
  canEdit: boolean
  canPaste: boolean
}>()

const emit = defineEmits<{
  select: [id: Id, isAdding: boolean]
  rename: [id: Id, name: string]
  setHidden: [id: Id, hidden: boolean]
  reorder: [ids: Id[], target: Id, place: DropPlace]
  act: [action: LayerAction]
  hover: [id: Id | undefined]
}>()

const collapsed = shallowRef(new Set<Id>())
const renaming = shallowRef<Id>()
const dragged = shallowRef<Id[]>([])
const drop = shallowRef<{ id: Id; place: DropPlace }>()
const menu = shallowRef<{ x: number; y: number }>()

const rows = computed(() => {
  const list: Row[] = []
  const addRows = (ids: readonly Id[], depth: number, isDimmed: boolean) => {
    for (const id of ids) {
      const layer = props.doc.nodes[id]
      if (layer === undefined) continue
      list.push({ layer, depth, isDimmed: isDimmed || layer.hidden })
      if (layer.kind === 'group' && !collapsed.value.has(id))
        addRows(layer.children, depth + 1, isDimmed || layer.hidden)
    }
  }
  addRows(props.doc.root, 0, false)
  return list
})

const enabledActions = computed((): Record<LayerAction, boolean> => {
  const hasSelection = props.selection.length > 0
  const hasGroup = props.selection.some(
    id => props.doc.nodes[id]?.kind === 'group',
  )
  return {
    group: props.canEdit && hasSelection,
    ungroup: props.canEdit && hasGroup,
    copy: hasSelection,
    paste: props.canEdit && props.canPaste,
    delete: props.canEdit && hasSelection,
  }
})

function toggleCollapsed(id: Id) {
  const next = new Set(collapsed.value)
  if (!next.delete(id)) next.add(id)
  collapsed.value = next
}

function finishRenaming(id: Id, name: string) {
  if (renaming.value !== id) return
  renaming.value = undefined
  emit('rename', id, name)
}

function startDrag(id: Id, event: DragEvent) {
  dragged.value = props.selection.includes(id) ? [...props.selection] : [id]
  event.dataTransfer?.setData('text/plain', id)
}

/** Groups take a drop inside in their middle half; a layer never goes into itself. */
function aimDrop({ layer }: Row, event: DragEvent) {
  if (!(event.currentTarget instanceof HTMLElement)) return
  if (dragged.value.some(id => listWithin(props.doc, id).includes(layer.id)))
    return
  const bounds = event.currentTarget.getBoundingClientRect()
  const ratio = (event.clientY - bounds.top) / bounds.height
  const edge = layer.kind === 'group' ? 0.25 : 0.5
  const place: DropPlace =
    ratio < edge ? 'before' : ratio > 1 - edge ? 'after' : 'inside'
  event.preventDefault()
  drop.value = { id: layer.id, place }
}

function finishDrop() {
  if (drop.value !== undefined)
    emit('reorder', dragged.value, drop.value.id, drop.value.place)
  endDrag()
}

function endDrag() {
  dragged.value = []
  drop.value = undefined
}

// A right-click on a row acts on the selection, so an unselected row is selected first.
function selectForMenu(id: Id) {
  if (!props.selection.includes(id)) emit('select', id, false)
}

function openMenu(event: MouseEvent) {
  menu.value = { x: event.clientX, y: event.clientY }
}

function chooseAction(action: LayerAction) {
  menu.value = undefined
  emit('act', action)
}
</script>

<template>
  <section aria-label="Layers" class="flex flex-col bg-background text-sm">
    <h2 class="px-3 pt-3 pb-2 text-xs font-medium text-muted-foreground">
      Layers
    </h2>
    <div
      role="tree"
      aria-label="Layers"
      aria-multiselectable="true"
      class="min-h-0 flex-1 overflow-y-auto pb-3"
      @contextmenu.prevent="openMenu"
    >
      <LayerRow
        v-for="row in rows"
        :key="row.layer.id"
        :layer="row.layer"
        :depth="row.depth"
        :is-selected="selection.includes(row.layer.id)"
        :is-collapsed="collapsed.has(row.layer.id)"
        :is-dimmed="row.isDimmed"
        :is-renaming="renaming === row.layer.id"
        :can-edit="canEdit"
        :check-name="name => checkLayerName(doc, name, row.layer.id)"
        :drop-place="drop?.id === row.layer.id ? drop.place : undefined"
        :draggable="canEdit && renaming !== row.layer.id"
        @select="isAdding => emit('select', row.layer.id, isAdding)"
        @toggle-collapsed="toggleCollapsed(row.layer.id)"
        @toggle-hidden="emit('setHidden', row.layer.id, !row.layer.hidden)"
        @start-rename="renaming = row.layer.id"
        @rename="name => finishRenaming(row.layer.id, name)"
        @cancel-rename="renaming = undefined"
        @dragstart="startDrag(row.layer.id, $event)"
        @dragover="aimDrop(row, $event)"
        @dragleave="drop = undefined"
        @drop="finishDrop"
        @dragend="endDrag"
        @pointerenter="emit('hover', row.layer.id)"
        @pointerleave="emit('hover', undefined)"
        @contextmenu="selectForMenu(row.layer.id)"
      />
    </div>
    <LayerMenu
      v-if="menu !== undefined"
      :x="menu.x"
      :y="menu.y"
      :enabled="enabledActions"
      @choose="chooseAction"
      @close="menu = undefined"
    />
  </section>
</template>
