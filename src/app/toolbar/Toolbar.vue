<script setup lang="ts">
import LayoutTemplate from '~icons/lucide/layout-template'
import Shapes from '~icons/lucide/shapes'

import { shapeKinds } from '../../document/shapes/kinds'
import type { Primitive } from '../../document/types'
import { templates } from '../../templates/templates'
import type { Template } from '../../templates/templates'
import type { Mode } from '../composables/useEditMode'
import ToolbarMenu from './ToolbarMenu.vue'
import { shapeIcons } from './shapeIcons'

const choices = [
  { mode: 'view', label: 'View' },
  { mode: 'edit', label: 'Edit', key: 'E' },
] as const
const shapes = (['box', 'cylinder', 'sphere'] satisfies Primitive[]).map(
  describeShape,
)
const moreShapes = (
  [
    'cone',
    'pyramid',
    'wedge',
    'prism',
    'tube',
    'slot',
    'dome',
    'ellipsoid',
    'capsule',
    'torus',
    'fillet',
  ] satisfies Primitive[]
).map(describeShape)
const templateItems = templates.map(({ name }) => ({
  id: name,
  label: name,
  icon: undefined,
}))

defineProps<{ mode: Mode; canMove: boolean }>()

const emit = defineEmits<{
  choose: [mode: 'view' | 'edit']
  move: []
  add: [primitive: Primitive]
  addTemplate: [template: Template]
}>()

function chooseTemplate(name: string) {
  const template = templates.find(template => template.name === name)
  if (template !== undefined) emit('addTemplate', template)
}

function describeShape(primitive: Primitive) {
  return {
    id: primitive,
    label: shapeKinds[primitive].name,
    icon: shapeIcons[primitive],
  }
}
</script>

<template>
  <div
    class="flex items-center gap-1 rounded-md border border-border bg-background/80 p-1 text-sm backdrop-blur"
  >
    <div role="group" aria-label="Mode" class="flex gap-1">
      <button
        v-for="choice in choices"
        :key="choice.mode"
        type="button"
        class="rounded px-2.5 py-1"
        :class="
          (choice.mode === 'view') === (mode === 'view')
            ? 'bg-foreground/10 text-foreground'
            : 'text-muted-foreground hover:bg-foreground/5'
        "
        :aria-pressed="(choice.mode === 'view') === (mode === 'view')"
        @click="emit('choose', choice.mode)"
      >
        {{ choice.label }}
        <kbd v-if="'key' in choice" class="ml-1 text-muted-foreground">{{
          choice.key
        }}</kbd>
      </button>
    </div>
    <template v-if="mode !== 'view'">
      <div
        role="separator"
        aria-orientation="vertical"
        class="mx-1 h-5 w-px bg-border"
      />
      <button
        type="button"
        class="rounded px-2.5 py-1 disabled:opacity-40"
        :class="
          mode === 'move'
            ? 'bg-foreground/10 text-foreground'
            : 'text-foreground hover:bg-foreground/5'
        "
        :aria-pressed="mode === 'move'"
        :disabled="!canMove"
        :title="canMove ? undefined : 'Select a layer first'"
        @click="emit('move')"
      >
        Move <kbd class="ml-1 text-muted-foreground">M</kbd>
      </button>
      <div
        role="separator"
        aria-orientation="vertical"
        class="mx-1 h-5 w-px bg-border"
      />
      <div role="group" aria-label="Add a shape" class="flex gap-1">
        <button
          v-for="shape in shapes"
          :key="shape.id"
          type="button"
          class="flex items-center gap-1.5 rounded px-2.5 py-1 text-foreground hover:bg-foreground/5"
          @click="emit('add', shape.id)"
        >
          <component :is="shape.icon" class="size-3.5 text-muted-foreground" />
          {{ shape.label }}
        </button>
        <ToolbarMenu
          label="More shapes"
          :icon="Shapes"
          :items="moreShapes"
          @choose="primitive => emit('add', primitive)"
        />
      </div>
      <div
        role="separator"
        aria-orientation="vertical"
        class="mx-1 h-5 w-px bg-border"
      />
      <ToolbarMenu
        label="Templates"
        :icon="LayoutTemplate"
        :items="templateItems"
        @choose="chooseTemplate"
      />
    </template>
  </div>
</template>
