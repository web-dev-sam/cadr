<script setup lang="ts">
import { computed, onMounted, useTemplateRef } from 'vue'

import { useElementSize, useEventListener, useWindowSize } from '@vueuse/core'

export type LayerAction = 'group' | 'ungroup' | 'copy' | 'paste' | 'delete'

const isMac = /Mac|iPhone|iPad/.test(navigator.userAgent)
const commandKey = isMac ? '⌘' : 'Ctrl+'
const items: { action: LayerAction; label: string; keys: string }[] = [
  { action: 'group', label: 'Group', keys: `${commandKey}G` },
  { action: 'ungroup', label: 'Ungroup', keys: `${commandKey}Shift+G` },
  { action: 'copy', label: 'Copy', keys: `${commandKey}C` },
  { action: 'paste', label: 'Paste', keys: `${commandKey}V` },
  { action: 'delete', label: 'Delete', keys: isMac ? '⌫' : 'Del' },
]
const windowMargin = 4

const props = defineProps<{
  x: number
  y: number
  enabled: Record<LayerAction, boolean>
}>()

const emit = defineEmits<{
  choose: [action: LayerAction]
  close: []
}>()

const { width: windowWidth, height: windowHeight } = useWindowSize()

const menuRef = useTemplateRef<HTMLElement>('menu')
const { width, height } = useElementSize(menuRef, undefined, {
  box: 'border-box',
})

// Opened near the bottom or right edge, the menu shifts so it stays on screen.
const placement = computed(() => ({
  left: `${Math.max(0, Math.min(props.x, windowWidth.value - width.value - windowMargin))}px`,
  top: `${Math.max(0, Math.min(props.y, windowHeight.value - height.value - windowMargin))}px`,
}))

// A press anywhere else, either button, closes the menu before that press does its own thing.
useEventListener(
  window,
  'pointerdown',
  event => {
    const isInside =
      event.target instanceof Node && menuRef.value?.contains(event.target)
    if (isInside !== true) emit('close')
  },
  { capture: true },
)

onMounted(() => {
  menuRef.value?.focus()
})
</script>

<template>
  <div
    ref="menu"
    role="menu"
    aria-label="Layer actions"
    tabindex="-1"
    class="fixed z-50 flex min-w-48 flex-col rounded-md border border-border bg-background p-1 text-sm shadow-lg outline-none"
    :style="placement"
    @keydown.esc.stop.prevent="emit('close')"
    @contextmenu.prevent
  >
    <button
      v-for="item in items"
      :key="item.action"
      type="button"
      role="menuitem"
      class="flex items-center justify-between gap-6 rounded px-2 py-1 text-left text-foreground enabled:hover:bg-foreground/10 disabled:text-muted-foreground"
      :disabled="!enabled[item.action]"
      @click="emit('choose', item.action)"
    >
      <span>{{ item.label }}</span>
      <kbd class="text-xs text-muted-foreground">{{ item.keys }}</kbd>
    </button>
  </div>
</template>
