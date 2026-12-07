<script setup lang="ts">
import { computed } from 'vue'
import Download from '~icons/lucide/download'
import PrinterIcon from '~icons/lucide/printer'

import type { Axis, Vec3 } from '../../document/types'
import { customPrinterName, printers } from '../../print/printers'
import type { Printer } from '../../print/printers'
import type { ExportFormat } from './usePrint'

const formats: { format: ExportFormat; label: string; hint: string }[] = [
  { format: 'stl', label: 'STL', hint: 'Mesh for any slicer' },
  { format: '3mf', label: '3MF', hint: 'Slicer file, placed on the bed' },
  { format: 'glb', label: 'GLB', hint: 'glTF for Blender and other 3D apps' },
]
const sizeFields: { axis: Axis; label: string }[] = [
  { axis: 0, label: 'Bed width' },
  { axis: 1, label: 'Bed depth' },
  { axis: 2, label: 'Print height' },
]

const props = defineProps<{
  printer: Printer
  exporting: ExportFormat | undefined
  canExport: boolean
}>()

const emit = defineEmits<{
  choosePrinter: [printer: Printer]
  export: [format: ExportFormat]
}>()

const isCustom = computed(
  () => !printers.some(printer => printer.name === props.printer.name),
)

function choosePrinter(event: Event) {
  if (!(event.target instanceof HTMLSelectElement)) return
  const name = event.target.value
  const preset = printers.find(printer => printer.name === name)
  emit(
    'choosePrinter',
    preset ?? { name: customPrinterName, bed: props.printer.bed },
  )
}

function setBedSize(axis: Axis, event: Event) {
  if (!(event.target instanceof HTMLInputElement)) return
  const size = Number(event.target.value)
  if (!Number.isFinite(size) || size <= 0) return
  const bed: Vec3 = [...props.printer.bed]
  bed[axis] = size
  emit('choosePrinter', { name: customPrinterName, bed })
}
</script>

<template>
  <div
    class="flex items-center gap-1 rounded-md border border-border bg-background/80 p-1 text-sm backdrop-blur"
  >
    <PrinterIcon
      class="ml-1.5 size-3.5 shrink-0 text-muted-foreground"
      aria-hidden="true"
    />
    <select
      aria-label="Printer"
      class="rounded bg-transparent px-1.5 py-1 text-foreground hover:bg-foreground/5"
      :value="isCustom ? customPrinterName : printer.name"
      @change="choosePrinter"
    >
      <option
        v-for="preset in printers"
        :key="preset.name"
        :value="preset.name"
        class="bg-background text-foreground"
      >
        {{ preset.name }}
      </option>
      <option :value="customPrinterName" class="bg-background text-foreground">
        {{ customPrinterName }}
      </option>
    </select>
    <template v-if="isCustom">
      <input
        v-for="field in sizeFields"
        :key="field.axis"
        type="number"
        min="1"
        class="w-14 rounded border border-border bg-transparent px-1 py-0.5 text-foreground tabular-nums"
        autocomplete="off"
        data-1p-ignore
        data-lpignore="true"
        data-bwignore
        data-protonpass-ignore
        data-form-type="other"
        :aria-label="`${field.label} in mm`"
        :value="printer.bed[field.axis]"
        @change="setBedSize(field.axis, $event)"
      />
      <span class="text-xs text-muted-foreground">mm</span>
    </template>
    <div
      role="separator"
      aria-orientation="vertical"
      class="mx-1 h-5 w-px bg-border"
    />
    <button
      v-for="choice in formats"
      :key="choice.format"
      type="button"
      class="flex items-center gap-1.5 rounded px-2.5 py-1 text-foreground enabled:hover:bg-foreground/5 disabled:opacity-40"
      :disabled="!canExport || exporting !== undefined"
      :title="canExport ? choice.hint : 'Nothing to print yet'"
      :aria-label="`Export the plate as ${choice.label}`"
      @click="emit('export', choice.format)"
    >
      <Download class="size-3.5 text-muted-foreground" aria-hidden="true" />
      {{ exporting === choice.format ? 'Exporting…' : choice.label }}
    </button>
  </div>
</template>
