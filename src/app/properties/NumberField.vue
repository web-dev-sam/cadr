<script setup lang="ts">
import { computed, nextTick, shallowRef, useTemplateRef } from 'vue'

import type { Axis } from '../../document/types'
import { evaluateExpression } from './expression'

const axisClasses: Record<Axis, string> = {
  0: 'group-hover/field:text-axis-x',
  1: 'group-hover/field:text-axis-y',
  2: 'group-hover/field:text-axis-z',
}
// How far the pointer travels before a press on the field becomes a drag rather than a click.
const dragSlop = 3

const props = defineProps<{
  label: string
  name: string
  value: number
  unit: 'mm' | '°'
  disabled: boolean
  axis: Axis | undefined
  /** What `50%` is half of; without it the field refuses `%`. */
  percentOf: number | undefined
}>()

const emit = defineEmits<{
  preview: [value: number]
  change: [value: number]
  cancel: []
  hover: [isHovered: boolean]
}>()

const inputRef = useTemplateRef<HTMLInputElement>('input')

const isEditing = shallowRef(false)

const shown = computed(() => String(Number(props.value.toFixed(2)) || 0))
const labelClass = computed(() =>
  props.axis === undefined ? '' : axisClasses[props.axis],
)

let press:
  | { startX: number; startValue: number; value: number; isDragging: boolean }
  | undefined

/** A press outside a field being typed in either drags the value sideways or, if it stays put, starts typing. */
function startPress(event: PointerEvent) {
  if (props.disabled || event.button !== 0 || isEditing.value) return
  if (!(event.currentTarget instanceof Element)) return
  event.preventDefault()
  event.currentTarget.setPointerCapture(event.pointerId)
  press = {
    startX: event.clientX,
    startValue: props.value,
    value: props.value,
    isDragging: false,
  }
}

function dragValue(event: PointerEvent) {
  if (press === undefined) return
  const distance = event.clientX - press.startX
  if (!press.isDragging && Math.abs(distance) < dragSlop) return
  press.isDragging = true
  press.value = roundToMicron(
    press.startValue + Math.round(distance) * readStep(event),
  )
  emit('preview', press.value)
}

function finishPress() {
  if (press === undefined) return
  const { isDragging, value, startValue } = press
  press = undefined
  if (!isDragging) {
    inputRef.value?.focus()
    inputRef.value?.select()
  } else if (value === startValue) emit('cancel')
  else emit('change', value)
}

function cancelPress() {
  if (press?.isDragging) emit('cancel')
  press = undefined
}

// The value may come back unchanged (a cap, a refused size), so the field shows it again either way.
async function commitText() {
  const input = inputRef.value
  if (input === null) return
  const typed = evaluateExpression(input.value, props.value, props.percentOf)
  if (typed !== undefined && typed !== props.value)
    emit('change', roundToMicron(typed))
  await nextTick()
  input.value = shown.value
}

async function finishEditing() {
  await commitText()
  isEditing.value = false
}

function stepBy(direction: 1 | -1, event: KeyboardEvent) {
  emit('change', roundToMicron(props.value + direction * readStep(event)))
}

function revertText() {
  if (inputRef.value !== null) inputRef.value.value = shown.value
  inputRef.value?.blur()
}

function roundToMicron(value: number) {
  return Math.round(value * 1000) / 1000
}

/** Shift steps ten times further, Alt a tenth as far. */
function readStep(event: { shiftKey: boolean; altKey: boolean }) {
  return event.shiftKey ? 10 : event.altKey ? 0.1 : 1
}
</script>

<template>
  <div
    class="group/field flex h-7 min-w-0 items-center rounded-md border border-border bg-foreground/5 focus-within:border-foreground/40"
    :class="[
      disabled ? 'opacity-60' : '',
      disabled || isEditing ? '' : 'cursor-ew-resize',
    ]"
    @pointerdown="startPress"
    @pointermove="dragValue"
    @pointerup="finishPress"
    @pointercancel="cancelPress"
    @pointerenter="emit('hover', true)"
    @pointerleave="emit('hover', false)"
  >
    <span
      class="w-6 shrink-0 text-center text-xs text-muted-foreground select-none"
      :class="labelClass"
    >
      {{ label }}
    </span>
    <input
      ref="input"
      class="w-full min-w-0 bg-transparent pr-1 outline-none"
      :class="isEditing ? '' : 'pointer-events-none select-none'"
      inputmode="decimal"
      autocomplete="off"
      data-1p-ignore
      data-lpignore="true"
      data-bwignore
      data-protonpass-ignore
      data-form-type="other"
      :aria-label="name"
      :value="shown"
      :disabled="disabled"
      @focus="isEditing = true"
      @blur="finishEditing"
      @keydown.enter="commitText"
      @keydown.esc="revertText"
      @keydown.up.prevent="stepBy(1, $event)"
      @keydown.down.prevent="stepBy(-1, $event)"
    />
    <span class="pr-1.5 text-xs text-muted-foreground select-none">{{
      unit
    }}</span>
  </div>
</template>
