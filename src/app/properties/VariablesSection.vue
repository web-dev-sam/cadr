<script setup lang="ts">
import { computed, nextTick, shallowRef, useTemplateRef } from 'vue'
import ChevronDown from '~icons/lucide/chevron-down'
import ChevronRight from '~icons/lucide/chevron-right'
import Plus from '~icons/lucide/plus'
import RemoveIcon from '~icons/lucide/x'

import { useLocalStorage } from '@vueuse/core'

import type { Command } from '../../document/commands'
import {
  evaluateExpression,
  isFormula,
} from '../../document/formulas/expression'
import type { Outcome } from '../../document/formulas/expression'
import { checkName, nameVariable } from '../../document/formulas/names'
import { createContext } from '../../document/formulas/solve'
import { checkVariable } from '../../document/formulas/variables'
import type { Doc, Variable } from '../../document/types'
import NumberField from './NumberField.vue'
import { listWords } from './useSuggestions'

const props = defineProps<{
  doc: Doc
  canEdit: boolean
}>()

const emit = defineEmits<{
  change: [command: Command]
  preview: [command: Command | undefined]
}>()

const isOpen = useLocalStorage('cadr.variablesOpen', true)
const nameInputsRef = useTemplateRef<HTMLInputElement[]>('nameInputs')

/** Why the name typed into row `index` was refused; it stays until fixed or Esc. */
const nameProblem = shallowRef<{ index: number; reason: string }>()

const words = computed(() => listWords(props.doc))

async function addVariable() {
  const name = nameVariable(props.doc.variables)
  isOpen.value = true
  emit('change', { type: 'addVariable', payload: { name, formula: '0' } })
  await nextTick()
  const input = nameInputsRef.value?.at(-1)
  input?.focus()
  input?.select()
}

function commitName(index: number, name: string, event: Event) {
  if (!(event.target instanceof HTMLInputElement)) return
  const newName = event.target.value.trim()
  const reason =
    newName === name ? undefined : checkName(props.doc.variables, newName)
  nameProblem.value = reason === undefined ? undefined : { index, reason }
  if (reason === undefined && newName !== name)
    emit('change', { type: 'renameVariable', payload: { name, newName } })
}

function revertName(name: string, event: Event) {
  if (!(event.target instanceof HTMLInputElement)) return
  nameProblem.value = undefined
  event.target.value = name
  event.target.blur()
}

// `+10` or `*2` works on the value once; anything else is the formula the variable keeps.
function evaluateVariable({ name, value }: Variable, text: string): Outcome {
  if (isFormula(text)) return checkVariable(props.doc, name, text)
  const once = evaluateExpression(text, {
    ...createContext(props.doc),
    current: value,
  })
  return once.ok ? checkVariable(props.doc, name, String(once.value)) : once
}

function createSetCommand(name: string, formula: string): Command {
  return { type: 'setVariable', payload: { name, formula } }
}
</script>

<template>
  <section aria-label="Variables" class="flex flex-col gap-1.5">
    <div class="flex items-center gap-1">
      <button
        type="button"
        class="flex flex-1 items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
        :aria-expanded="isOpen"
        @click="isOpen = !isOpen"
      >
        <ChevronDown v-if="isOpen" class="size-3.5" />
        <ChevronRight v-else class="size-3.5" />
        Variables
      </button>
      <button
        v-if="canEdit"
        type="button"
        class="grid size-6 place-items-center rounded text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
        aria-label="Add variable"
        title="Add variable"
        @click="addVariable"
      >
        <Plus class="size-3.5" />
      </button>
    </div>
    <template v-if="isOpen">
      <p
        v-if="doc.variables.length === 0"
        class="text-xs text-muted-foreground"
      >
        A variable is a number every field can use as $name. Change it once and
        each shape using it follows. A field can also use another layer's
        numbers, as Name.width or Name.top.
      </p>
      <div
        v-for="(variable, index) in doc.variables"
        :key="index"
        class="flex flex-col gap-1"
      >
        <div class="flex items-start gap-1">
          <input
            ref="nameInputs"
            class="h-7 w-28 min-w-0 shrink-0 rounded-md border bg-transparent px-1.5 outline-none disabled:opacity-60"
            :class="
              nameProblem?.index === index
                ? 'border-destructive'
                : 'border-border focus:border-foreground/40'
            "
            autocomplete="off"
            spellcheck="false"
            data-1p-ignore
            data-lpignore="true"
            data-bwignore
            data-protonpass-ignore
            data-form-type="other"
            :aria-label="`Name of $${variable.name}`"
            :aria-invalid="nameProblem?.index === index"
            :value="variable.name"
            :disabled="!canEdit"
            @keydown.enter="commitName(index, variable.name, $event)"
            @keydown.esc="revertName(variable.name, $event)"
            @blur="commitName(index, variable.name, $event)"
          />
          <NumberField
            class="min-w-0 flex-1"
            label="="
            :name="`Value of $${variable.name}`"
            :value="variable.value"
            :formula="
              isFormula(variable.formula) ? variable.formula : undefined
            "
            :unit="undefined"
            :axis="undefined"
            :disabled="!canEdit"
            :evaluate="text => evaluateVariable(variable, text)"
            :words="{
              ...words,
              variables: words.variables.filter(name => name !== variable.name),
            }"
            @preview="
              value =>
                emit('preview', createSetCommand(variable.name, String(value)))
            "
            @change="
              value =>
                emit('change', createSetCommand(variable.name, String(value)))
            "
            @change-formula="
              text => emit('change', createSetCommand(variable.name, text))
            "
            @cancel="emit('preview', undefined)"
          />
          <button
            v-if="canEdit"
            type="button"
            class="grid size-7 shrink-0 place-items-center rounded text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
            :aria-label="`Delete $${variable.name}`"
            :title="`Delete $${variable.name}; fields using it keep their number`"
            @click="
              emit('change', {
                type: 'deleteVariable',
                payload: { name: variable.name },
              })
            "
          >
            <RemoveIcon class="size-3.5" />
          </button>
        </div>
        <p
          v-if="nameProblem?.index === index"
          role="alert"
          class="text-xs text-destructive"
        >
          {{ nameProblem.reason }}
        </p>
      </div>
    </template>
  </section>
</template>
