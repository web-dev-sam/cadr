<script setup lang="ts">
import { computed, shallowRef, useTemplateRef, watch } from 'vue'
import Check from '~icons/lucide/check'
import ChevronDown from '~icons/lucide/chevron-down'
import Copy from '~icons/lucide/copy'
import Download from '~icons/lucide/download'
import FilePlus from '~icons/lucide/file-plus'
import Pencil from '~icons/lucide/pencil'
import Trash from '~icons/lucide/trash'
import Upload from '~icons/lucide/upload'

import { useEventListener, useFileDialog } from '@vueuse/core'

import type { DocumentEntry } from '../../document/list/documentList'
import { readExportFile } from '../../document/list/exportFile'
import type { NamedDocument } from '../../document/list/exportFile'
import type { Id } from '../../document/types'

const props = defineProps<{
  documents: readonly DocumentEntry[]
  openId: Id
}>()

const emit = defineEmits<{
  open: [id: Id]
  create: []
  copy: []
  rename: [name: string]
  remove: [id: Id]
  export: []
  import: [documents: NamedDocument[]]
}>()

const { open: pickFile, onChange: onFilePicked } = useFileDialog({
  accept: '.json,application/json',
  multiple: false,
  reset: true,
})

const menuRef = useTemplateRef<HTMLElement>('menu')
const nameInputRef = useTemplateRef<HTMLInputElement>('nameInput')

const isOpen = shallowRef(false)
const isRenaming = shallowRef(false)

const openName = computed(
  () => props.documents.find(entry => entry.id === props.openId)?.name ?? '',
)

watch(nameInputRef, input => {
  input?.focus()
  input?.select()
})

// A press outside the menu and its button closes it, as the toolbar menus do.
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

onFilePicked(files => void importFile(files?.[0]))

function choose(action: 'create' | 'copy' | 'export') {
  isOpen.value = false
  if (action === 'create') emit('create')
  else if (action === 'copy') emit('copy')
  else emit('export')
}

function startImporting() {
  isOpen.value = false
  pickFile()
}

async function importFile(file: File | undefined) {
  if (file === undefined) return
  const documents = readExportFile(await file.text())
  if (documents === undefined)
    window.alert(
      `“${file.name}” is not a cadr export, or comes from a newer cadr.`,
    )
  else emit('import', documents)
}

function openEntry(id: Id) {
  isOpen.value = false
  emit('open', id)
}

function startRenaming() {
  isOpen.value = false
  isRenaming.value = true
}

// Enter and leaving the field both finish, so the second one finds nothing left to do.
function finishRenaming() {
  if (!isRenaming.value || nameInputRef.value === null) return
  isRenaming.value = false
  emit('rename', nameInputRef.value.value)
}

function removeEntry({ id, name }: DocumentEntry) {
  if (window.confirm(`Delete “${name}”? This can’t be undone.`))
    emit('remove', id)
}
</script>

<template>
  <div ref="menu" class="relative border-b border-border p-2 text-sm">
    <input
      v-if="isRenaming"
      ref="nameInput"
      class="h-7 w-full rounded-md border border-border bg-background px-2 font-medium outline-none"
      autocomplete="off"
      data-1p-ignore
      data-lpignore="true"
      data-bwignore
      data-protonpass-ignore
      data-form-type="other"
      :value="openName"
      aria-label="Document name"
      @keydown.enter="finishRenaming"
      @keydown.esc="isRenaming = false"
      @blur="finishRenaming"
    />
    <button
      v-else
      type="button"
      class="flex h-7 w-full items-center gap-1.5 rounded-md px-2 text-left font-medium text-foreground hover:bg-foreground/5"
      aria-haspopup="menu"
      :aria-expanded="isOpen"
      title="Documents; double-click to rename"
      @click="isOpen = !isOpen"
      @dblclick="startRenaming"
    >
      <span class="min-w-0 flex-1 truncate">{{ openName }}</span>
      <ChevronDown class="size-3.5 shrink-0 text-muted-foreground" />
    </button>
    <div
      v-if="isOpen"
      role="menu"
      aria-label="Documents"
      class="absolute inset-x-2 top-full z-50 -mt-1 flex flex-col rounded-md border border-border bg-background p-1 shadow-lg"
      @keydown.esc.stop.prevent="isOpen = false"
    >
      <div
        v-for="entry in documents"
        :key="entry.id"
        class="group/entry flex items-center rounded hover:bg-foreground/10"
      >
        <button
          type="button"
          role="menuitemradio"
          :aria-checked="entry.id === openId"
          class="flex min-w-0 flex-1 items-center gap-1.5 px-2 py-1 text-left text-foreground"
          @click="openEntry(entry.id)"
        >
          <Check
            class="size-3.5 shrink-0"
            :class="entry.id === openId ? 'text-foreground' : 'invisible'"
          />
          <span class="truncate">{{ entry.name }}</span>
        </button>
        <button
          type="button"
          role="menuitem"
          class="mr-1 grid size-6 shrink-0 place-items-center rounded text-muted-foreground invisible group-hover/entry:visible hover:text-destructive focus-visible:visible"
          :aria-label="`Delete ${entry.name}`"
          @click="removeEntry(entry)"
        >
          <Trash class="size-3.5" />
        </button>
      </div>
      <div role="separator" class="my-1 h-px bg-border" />
      <button
        type="button"
        role="menuitem"
        class="flex items-center gap-1.5 rounded px-2 py-1 text-left text-foreground hover:bg-foreground/10"
        @click="choose('create')"
      >
        <FilePlus class="size-3.5 text-muted-foreground" />
        New document
      </button>
      <button
        type="button"
        role="menuitem"
        class="flex items-center gap-1.5 rounded px-2 py-1 text-left text-foreground hover:bg-foreground/10"
        @click="choose('copy')"
      >
        <Copy class="size-3.5 text-muted-foreground" />
        Duplicate
      </button>
      <button
        type="button"
        role="menuitem"
        class="flex items-center gap-1.5 rounded px-2 py-1 text-left text-foreground hover:bg-foreground/10"
        @click="startRenaming"
      >
        <Pencil class="size-3.5 text-muted-foreground" />
        Rename
      </button>
      <div role="separator" class="my-1 h-px bg-border" />
      <button
        type="button"
        role="menuitem"
        class="flex items-center gap-1.5 rounded px-2 py-1 text-left text-foreground hover:bg-foreground/10"
        title="Every document in one file, to import on another device"
        @click="choose('export')"
      >
        <Download class="size-3.5 text-muted-foreground" />
        Export all documents
      </button>
      <button
        type="button"
        role="menuitem"
        class="flex items-center gap-1.5 rounded px-2 py-1 text-left text-foreground hover:bg-foreground/10"
        title="Adds the documents of an exported file; none here are replaced"
        @click="startImporting"
      >
        <Upload class="size-3.5 text-muted-foreground" />
        Import documents…
      </button>
    </div>
  </div>
</template>
