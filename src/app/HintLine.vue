<script setup lang="ts">
const hints = [
  { keys: 'Click a shape', action: 'focus it' },
  { keys: 'Drag', action: 'orbit' },
  { keys: 'Scroll', action: 'zoom' },
  { keys: 'Click empty space, Esc or Shift+1', action: 'show all' },
  { keys: 'Arrows', action: 'orbit' },
  { keys: '+ −', action: 'zoom' },
  { keys: 'View cube', action: 'click a face, edge or corner' },
]
</script>

<template>
  <ul
    class="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-md border border-border bg-background/80 px-3 py-1.5 text-sm backdrop-blur"
  >
    <li v-for="hint in hints" :key="hint.keys" class="text-muted-foreground">
      <span class="text-foreground">{{ hint.keys }}</span>
      {{ hint.action }}
    </li>
  </ul>
</template>
