<script setup lang="ts">
import { computed, shallowRef, useTemplateRef, watch } from 'vue'
import IntersectIcon from '~icons/gis/intersection'
import HoleIcon from '~icons/gis/sym-difference'
import ChevronDown from '~icons/lucide/chevron-down'
import ChevronRight from '~icons/lucide/chevron-right'
import Eye from '~icons/lucide/eye'
import EyeOff from '~icons/lucide/eye-off'
import Group from '~icons/lucide/group'

import type { DropPlace } from '../document/commands'
import type { Layer } from '../document/types'
import { shapeIcons } from './toolbar/shapeIcons'

const dropClasses: Record<DropPlace, string> = {
  before: 'shadow-[inset_0_2px_0_0_var(--foreground)]',
  after: 'shadow-[inset_0_-2px_0_0_var(--foreground)]',
  inside: 'ring-1 ring-inset ring-foreground',
}

const props = defineProps<{
  layer: Layer
  depth: number
  isSelected: boolean
  isCollapsed: boolean
  /** Hidden itself or inside a hidden group. */
  isDimmed: boolean
  isRenaming: boolean
  canEdit: boolean
  /** Why a name is refused, if it is. */
  checkName: (name: string) => string | undefined
  dropPlace: DropPlace | undefined
}>()

const emit = defineEmits<{
  select: [isAdding: boolean]
  toggleCollapsed: []
  toggleHidden: []
  startRename: []
  rename: [name: string]
  cancelRename: []
}>()

const nameInputRef = useTemplateRef<HTMLInputElement>('nameInput')

/** Why the name typed was refused; it stays until fixed or Esc. */
const nameProblem = shallowRef<string>()

const icon = computed(() =>
  props.layer.kind === 'group' ? Group : shapeIcons[props.layer.primitive],
)
const role = computed(() =>
  props.layer.kind === 'shape' ? props.layer.role : undefined,
)
const rowClass = computed(() => [
  props.isSelected ? 'bg-foreground/10' : 'hover:bg-foreground/5',
  props.dropPlace === undefined ? '' : dropClasses[props.dropPlace],
])
const indent = computed(() => ({ paddingLeft: `${props.depth * 12 + 4}px` }))

// Set once, not bound: a refused name stays in the field to fix, through the re-render its reason brings.
watch(nameInputRef, input => {
  nameProblem.value = undefined
  if (input === null) return
  input.value = props.layer.name
  input.focus()
  input.select()
})

function startRenaming() {
  if (props.canEdit) emit('startRename')
}

function finishRenaming() {
  if (nameInputRef.value === null) return
  const name = nameInputRef.value.value.trim()
  nameProblem.value =
    name === props.layer.name ? undefined : props.checkName(name)
  if (nameProblem.value === undefined) emit('rename', name)
}
</script>

<template>
  <div
    role="treeitem"
    :aria-selected="isSelected"
    :aria-level="depth + 1"
    :aria-expanded="layer.kind === 'group' ? !isCollapsed : undefined"
    class="group/row relative flex h-7 items-center gap-1 pr-1 select-none"
    :class="rowClass"
    :style="indent"
    @click="emit('select', $event.shiftKey)"
    @dblclick="startRenaming"
  >
    <button
      v-if="layer.kind === 'group'"
      type="button"
      class="grid size-5 shrink-0 place-items-center rounded text-muted-foreground hover:text-foreground"
      :aria-label="isCollapsed ? `Open ${layer.name}` : `Close ${layer.name}`"
      @click.stop="emit('toggleCollapsed')"
    >
      <ChevronRight v-if="isCollapsed" class="size-3.5" />
      <ChevronDown v-else class="size-3.5" />
    </button>
    <span v-else class="w-5 shrink-0" />
    <!-- A hole's or intersect's icon is dashed, like its faint copy in the view. -->
    <component
      :is="icon"
      class="size-3.5 shrink-0 text-muted-foreground"
      :class="
        role === 'hole' || role === 'intersect' ? '[stroke-dasharray:2_2]' : ''
      "
    />
    <input
      v-if="isRenaming"
      ref="nameInput"
      class="min-w-0 flex-1 rounded-sm border bg-background px-1 outline-none"
      :class="
        nameProblem === undefined ? 'border-border' : 'border-destructive'
      "
      :aria-invalid="nameProblem !== undefined"
      autocomplete="off"
      data-1p-ignore
      data-lpignore="true"
      data-bwignore
      data-protonpass-ignore
      data-form-type="other"
      :aria-label="`Name of ${layer.name}`"
      @click.stop
      @keydown.enter="finishRenaming"
      @keydown.esc="emit('cancelRename')"
      @blur="finishRenaming"
    />
    <span
      v-else
      class="min-w-0 flex-1 truncate px-1"
      :class="isDimmed ? 'text-muted-foreground' : 'text-foreground'"
    >
      {{ layer.name
      }}<span v-if="role !== undefined && role !== 'solid'" class="sr-only"
        >, {{ role }}</span
      >
    </span>
    <p
      v-if="isRenaming && nameProblem !== undefined"
      role="alert"
      class="absolute top-full right-1 left-1 z-10 rounded-md border border-destructive bg-background px-1.5 py-1 text-xs text-destructive"
    >
      {{ nameProblem }}
    </p>
    <HoleIcon
      v-if="role === 'hole'"
      class="size-3 shrink-0 text-muted-foreground"
      aria-hidden="true"
    />
    <IntersectIcon
      v-else-if="role === 'intersect'"
      class="size-3 shrink-0 text-muted-foreground"
      aria-hidden="true"
    />
    <button
      type="button"
      class="grid size-6 shrink-0 place-items-center rounded text-muted-foreground hover:text-foreground"
      :class="layer.hidden ? '' : 'invisible group-hover/row:visible'"
      :aria-label="layer.hidden ? `Show ${layer.name}` : `Hide ${layer.name}`"
      @click.stop="emit('toggleHidden')"
    >
      <EyeOff v-if="layer.hidden" class="size-3.5" />
      <Eye v-else class="size-3.5" />
    </button>
  </div>
</template>
