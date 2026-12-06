<script setup lang="ts">
import { Box, Circle, Cylinder } from '@lucide/vue'

import type { Primitive } from '../document/types'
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
}>()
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
    </template>
  </div>
</template>
