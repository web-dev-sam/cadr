<script setup lang="ts">
import type { Component } from 'vue'
import IntersectIcon from '~icons/gis/intersection'
import HoleIcon from '~icons/gis/sym-difference'

import type { Role } from '../../document/types'

const choices: {
  role: Role
  label: string
  hint: string
  icon?: Component
}[] = [
  { role: 'solid', label: 'Solid', hint: 'Printed' },
  {
    role: 'hole',
    label: 'Hole',
    icon: HoleIcon,
    hint: 'Removes what is inside it, in its group',
  },
  {
    role: 'intersect',
    label: 'Intersect',
    icon: IntersectIcon,
    hint: 'Not printed; removes what is outside it, in its group',
  },
]

defineProps<{
  /** Undefined when the selection holds more than one. */
  role: Role | undefined
  disabled: boolean
}>()

const emit = defineEmits<{ change: [role: Role] }>()
</script>

<template>
  <div
    role="group"
    aria-label="Solid, hole or intersect"
    class="grid grid-cols-3 gap-1 rounded-md border border-border p-0.5"
  >
    <button
      v-for="choice in choices"
      :key="choice.role"
      type="button"
      class="flex items-center justify-center gap-1.5 rounded px-2 py-1 disabled:opacity-50"
      :class="
        role === choice.role
          ? 'bg-foreground/10 text-foreground'
          : 'text-muted-foreground enabled:hover:bg-foreground/5'
      "
      :title="choice.hint"
      :aria-pressed="role === choice.role"
      :disabled="disabled"
      @click="emit('change', choice.role)"
    >
      <component
        :is="choice.icon"
        v-if="choice.icon !== undefined"
        class="size-3.5 shrink-0"
        aria-hidden="true"
      />
      {{ choice.label }}
    </button>
  </div>
</template>
