<script setup lang="ts">
import { computed, nextTick, shallowRef, useTemplateRef, watch } from 'vue'

import { isFormula } from '../../document/formulas/expression'
import type { Outcome } from '../../document/formulas/expression'
import type { Axis } from '../../document/types'
import { useSuggestions } from './useSuggestions'
import type { Words } from './useSuggestions'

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
  /** What was typed and kept; the field shows it, with its result at the right. */
  formula: string | undefined
  unit: 'mm' | '°' | undefined
  disabled: boolean
  axis: Axis | undefined
  /** What typed text comes to, or why it can't be read. */
  evaluate: (text: string) => Outcome
  /** What typing offers: variables after `$`, layers, and a layer's fields after `Name.`. */
  words: Words
}>()

const emit = defineEmits<{
  preview: [value: number]
  change: [value: number]
  changeFormula: [text: string, value: number]
  cancel: []
  hover: [isHovered: boolean]
}>()

const inputRef = useTemplateRef<HTMLInputElement>('input')
const { suggestions, mark, chosen, readTyped, close, moveChoice, pick } =
  useSuggestions(inputRef, () => props.words)

const isEditing = shallowRef(false)
/** What the input holds: what is being typed, else the formula or number. */
const text = shallowRef(props.formula ?? formatNumber(props.value))
/** Why the text last committed was refused; it stays in the field until fixed or Esc. */
const reason = shallowRef<string>()

const shown = computed(() => formatNumber(props.value))
const display = computed(() => props.formula ?? shown.value)
const labelClass = computed(() =>
  props.axis === undefined ? '' : axisClasses[props.axis],
)
const result = computed(() => {
  if (!isEditing.value) return props.formula === undefined ? '' : shown.value
  if (!isFormula(text.value)) return ''
  const outcome = props.evaluate(text.value)
  return outcome.ok ? formatNumber(outcome.value) : ''
})

watch(display, shownText => {
  reason.value = undefined
  text.value = shownText
})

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

function startEditing() {
  isEditing.value = true
}

function trackText() {
  text.value = inputRef.value?.value ?? ''
  readTyped()
}

// The value may come back unchanged (a cap, a refused size), so the field shows it again either way.
async function commitText() {
  const typed = text.value.trim()
  close()
  if (typed === '' || typed === display.value) {
    reason.value = undefined
    text.value = display.value
    return
  }
  const outcome = props.evaluate(typed)
  if (!outcome.ok) {
    reason.value = outcome.reason
    return
  }
  reason.value = undefined
  if (isFormula(typed)) emit('changeFormula', typed, outcome.value)
  else emit('change', roundToMicron(outcome.value))
  await nextTick()
  text.value = display.value
}

async function finishEditing() {
  await commitText()
  isEditing.value = false
}

function actOnKey(event: KeyboardEvent) {
  const { key } = event
  const isListing = suggestions.value.length > 0
  if (isListing && (key === 'ArrowDown' || key === 'ArrowUp')) {
    event.preventDefault()
    moveChoice(key === 'ArrowDown' ? 1 : -1)
  } else if (isListing && (key === 'Enter' || key === 'Tab')) {
    event.preventDefault()
    pickName(undefined)
  } else if (isListing && key === 'Escape') close()
  else if (key === 'Enter') void commitText()
  else if (key === 'Escape') revertText()
  else if (key === 'ArrowUp' || key === 'ArrowDown') {
    event.preventDefault()
    emit(
      'change',
      roundToMicron(
        props.value + (key === 'ArrowUp' ? 1 : -1) * readStep(event),
      ),
    )
  }
}

function pickName(name: string | undefined) {
  pick(name)
  text.value = inputRef.value?.value ?? ''
}

function revertText() {
  reason.value = undefined
  close()
  text.value = display.value
  inputRef.value?.blur()
}

function formatNumber(value: number) {
  return String(Number(value.toFixed(2)) || 0)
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
  <div class="relative flex flex-col gap-1">
    <div
      class="group/field flex h-7 min-w-0 items-center rounded-md border bg-foreground/5"
      :class="[
        reason === undefined
          ? 'border-border focus-within:border-foreground/40'
          : 'border-destructive',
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
        class="w-full min-w-0 truncate bg-transparent pr-1 outline-none"
        :class="isEditing ? '' : 'pointer-events-none select-none'"
        role="combobox"
        aria-autocomplete="list"
        :aria-expanded="suggestions.length > 0"
        :aria-invalid="reason !== undefined"
        autocomplete="off"
        spellcheck="false"
        data-1p-ignore
        data-lpignore="true"
        data-bwignore
        data-protonpass-ignore
        data-form-type="other"
        :aria-label="name"
        :value="text"
        :disabled="disabled"
        @focus="startEditing"
        @blur="finishEditing"
        @input="trackText"
        @keydown="actOnKey"
      />
      <span
        v-if="result !== ''"
        class="shrink-0 pr-1 text-xs text-muted-foreground select-none"
      >
        = {{ result }}
      </span>
      <span
        v-if="unit !== undefined"
        class="pr-1.5 text-xs text-muted-foreground select-none"
        >{{ unit }}</span
      >
    </div>
    <p
      v-if="reason !== undefined"
      role="alert"
      class="text-xs text-destructive"
    >
      {{ reason }}
    </p>
    <ul
      v-if="suggestions.length > 0"
      role="listbox"
      :aria-label="`Suggestions for ${name}`"
      class="absolute top-8 right-0 left-0 z-10 flex flex-col rounded-md border border-border bg-background p-0.5"
    >
      <li
        v-for="(suggestion, index) in suggestions"
        :key="suggestion"
        role="option"
        :aria-selected="index === chosen"
        class="cursor-default truncate rounded px-2 py-1"
        :class="index === chosen ? 'bg-foreground/10' : ''"
        @pointerdown.prevent="pickName(suggestion)"
      >
        {{ mark }}{{ suggestion }}
      </li>
    </ul>
  </div>
</template>
