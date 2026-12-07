<script setup lang="ts">
import { shallowRef, useTemplateRef } from 'vue'
import Box from '~icons/lucide/box'
import Circle from '~icons/lucide/circle'
import Cylinder from '~icons/lucide/cylinder'
import LayoutTemplate from '~icons/lucide/layout-template'

import { useEventListener } from '@vueuse/core'

import type { Primitive } from '../document/types'
import { templates } from '../templates/templates'
import type { Template } from '../templates/templates'
import type { Mode } from './composables/useEditMode'

const choices = [
  { mode: 'view', label: 'View' },
  { mode: 'edit', label: 'Edit', key: 'E' },
] as const
const shapes = [
  { primitive: 'box', label: 'Box', icon: Box },
  { primitive: 'cylinder', label: 'Cylinder', icon: Cylinder },
  { primitive: 'sphere', label: 'Sphere', icon: Circle },
] as const

defineProps<{ mode: Mode; canMove: boolean }>()

const emit = defineEmits<{
  choose: [mode: 'view' | 'edit']
  move: []
  add: [primitive: Primitive]
  addTemplate: [template: Template]
}>()

const templateMenuRef = useTemplateRef<HTMLElement>('templateMenu')

const isTemplateMenuOpen = shallowRef(false)

// A press outside the menu and its button closes it, as the layer menu does.
useEventListener(
  window,
  'pointerdown',
  event => {
    const isInside =
      event.target instanceof Node &&
      templateMenuRef.value?.contains(event.target)
    if (isInside !== true) isTemplateMenuOpen.value = false
  },
  { capture: true },
)

function chooseTemplate(template: Template) {
  isTemplateMenuOpen.value = false
  emit('addTemplate', template)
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
          :key="shape.primitive"
          type="button"
          class="flex items-center gap-1.5 rounded px-2.5 py-1 text-foreground hover:bg-foreground/5"
          @click="emit('add', shape.primitive)"
        >
          <component :is="shape.icon" class="size-3.5 text-muted-foreground" />
          {{ shape.label }}
        </button>
      </div>
      <div
        role="separator"
        aria-orientation="vertical"
        class="mx-1 h-5 w-px bg-border"
      />
      <div ref="templateMenu" class="relative">
        <button
          type="button"
          class="flex items-center gap-1.5 rounded px-2.5 py-1 text-foreground hover:bg-foreground/5"
          aria-haspopup="menu"
          :aria-expanded="isTemplateMenuOpen"
          @click="isTemplateMenuOpen = !isTemplateMenuOpen"
        >
          <LayoutTemplate class="size-3.5 text-muted-foreground" />
          Templates
        </button>
        <div
          v-if="isTemplateMenuOpen"
          role="menu"
          aria-label="Templates"
          class="absolute top-full left-0 z-50 mt-2 flex min-w-56 flex-col rounded-md border border-border bg-background p-1 shadow-lg"
          @keydown.esc.stop.prevent="isTemplateMenuOpen = false"
        >
          <button
            v-for="template in templates"
            :key="template.name"
            type="button"
            role="menuitem"
            class="rounded px-2 py-1 text-left text-foreground hover:bg-foreground/10"
            @click="chooseTemplate(template)"
          >
            {{ template.name }}
          </button>
        </div>
      </div>
    </template>
  </div>
</template>
