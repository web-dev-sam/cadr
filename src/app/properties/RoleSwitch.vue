<script setup lang="ts">
import type { Role } from '../../document/types'

const choices: { role: Role; label: string }[] = [
  { role: 'solid', label: 'Solid' },
  { role: 'hole', label: 'Hole' },
]

defineProps<{
  /** Undefined when the selection holds both. */
  role: Role | undefined
  disabled: boolean
}>()

const emit = defineEmits<{ change: [role: Role] }>()
</script>

<template>
  <div
    role="group"
    aria-label="Solid or hole"
    class="grid grid-cols-2 gap-1 rounded-md border border-border p-0.5"
  >
    <button
      v-for="choice in choices"
      :key="choice.role"
      type="button"
      class="rounded px-2.5 py-1 disabled:opacity-50"
      :class="
        role === choice.role
          ? 'bg-foreground/10 text-foreground'
          : 'text-muted-foreground enabled:hover:bg-foreground/5'
      "
      :aria-pressed="role === choice.role"
      :disabled="disabled"
      @click="emit('change', choice.role)"
    >
      {{ choice.label }}
    </button>
  </div>
</template>
