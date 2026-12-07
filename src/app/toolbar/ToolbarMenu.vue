<script setup lang="ts" generic="Choice extends string">
import { shallowRef, useTemplateRef } from 'vue'
import type { Component } from 'vue'

import { useEventListener } from '@vueuse/core'

type Item = { id: Choice; label: string; icon: Component | undefined }

defineProps<{ label: string; icon: Component; items: readonly Item[] }>()

const emit = defineEmits<{ choose: [id: Choice] }>()

const menuRef = useTemplateRef<HTMLElement>('menu')

const isOpen = shallowRef(false)

// A press outside the menu and its button closes it, as the layer menu does.
useEventListener(
  window,
  'pointerdown',
  event => {
    const isInside =
      event.target instanceof Node && menuRef.value?.contains(event.target)
    if (isInside !== true) isOpen.value = false
  },
  { capture: true },
)

function choose(id: Choice) {
  isOpen.value = false
  emit('choose', id)
}
</script>

<template>
  <div ref="menu" class="relative">
    <button
      type="button"
      class="flex items-center gap-1.5 rounded px-2.5 py-1 text-foreground hover:bg-foreground/5"
      aria-haspopup="menu"
      :aria-expanded="isOpen"
      @click="isOpen = !isOpen"
    >
      <component :is="icon" class="size-3.5 text-muted-foreground" />
      {{ label }}
    </button>
    <div
      v-if="isOpen"
      role="menu"
      :aria-label="label"
      class="absolute top-full left-0 z-50 mt-2 flex min-w-56 flex-col rounded-md border border-border bg-background p-1 shadow-lg"
      @keydown.esc.stop.prevent="isOpen = false"
    >
      <button
        v-for="item in items"
        :key="item.id"
        type="button"
        role="menuitem"
        class="flex items-center gap-1.5 rounded px-2 py-1 text-left text-foreground hover:bg-foreground/10"
        @click="choose(item.id)"
      >
        <component
          :is="item.icon"
          v-if="item.icon !== undefined"
          class="size-3.5 text-muted-foreground"
        />
        {{ item.label }}
      </button>
    </div>
  </div>
</template>
