<script setup lang="ts">
import { computed } from 'vue'

import type { Command } from '../../document/commands'
import {
  evaluateExpression,
  isFormula,
} from '../../document/formulas/expression'
import { checkFormula } from '../../document/formulas/shapeFormulas'
import { createContext } from '../../document/formulas/solve'
import { listWithin, measureBounds } from '../../document/tree'
import type {
  Axis,
  Doc,
  FormulaField,
  Id,
  Role,
  Vec3,
} from '../../document/types'
import type { AxisGuide } from '../../viewport/moveTool'
import NumberField from './NumberField.vue'
import RoleSwitch from './RoleSwitch.vue'
import VariablesSection from './VariablesSection.vue'
import { listShapeFields } from './shapeFields'
import type { Field } from './shapeFields'
import { listWords } from './useSuggestions'

const axes: Axis[] = [0, 1, 2]
const axisLabels = ['X', 'Y', 'Z']
const positionNames: FormulaField[] = ['x', 'y', 'z']
const turnNames: FormulaField[] = ['turnX', 'turnY', 'turnZ']

const props = defineProps<{
  doc: Doc
  selection: readonly Id[]
  /** How far a move in progress has the copy from the selection. */
  moveOffset: Vec3 | undefined
  canEdit: boolean
}>()

const emit = defineEmits<{
  change: [command: Command]
  preview: [command: Command | undefined]
  showAxis: [guide: AxisGuide | undefined]
}>()

const layer = computed(() => {
  const [id] = props.selection
  return props.selection.length === 1 && id !== undefined
    ? props.doc.nodes[id]
    : undefined
})
const shape = computed(() =>
  layer.value?.kind === 'shape' ? layer.value : undefined,
)
const title = computed(() => {
  if (layer.value !== undefined) return layer.value.name
  return `${props.selection.length} layers`
})
/** The role every shape in the selection shares; `mixed` when they differ, undefined without shapes. */
const role = computed((): Role | 'mixed' | undefined => {
  const roles = new Set(
    props.selection
      .flatMap(id => listWithin(props.doc, id))
      .flatMap(id => {
        const layer = props.doc.nodes[id]
        return layer?.kind === 'shape' ? [layer.role] : []
      }),
  )
  const [only] = roles
  return roles.size > 1 ? 'mixed' : only
})
const context = computed(() => createContext(props.doc))
const words = computed(() => listWords(props.doc))

const positionFields = computed((): Field[] => {
  const bounds = measureBounds(props.doc, props.selection)
  if (bounds === undefined) return []
  const ids = [...props.selection]
  return axes.map(axis => {
    const offset = props.moveOffset?.[axis] ?? 0
    return {
      label: axisLabels[axis] ?? '',
      name: `Position ${axisLabels[axis]}`,
      value: bounds.anchor[axis] + offset,
      unit: 'mm',
      guide: { axis, isAlongShape: false },
      percentOf: bounds.size[axis],
      createCommand: value => ({
        type: 'setPosition',
        payload: { ids, axis, value },
      }),
      ...createFormula(positionNames[axis], offset === 0),
    }
  })
})

const rotationFields = computed((): Field[] => {
  if (shape.value === undefined) return []
  const { id, rotation } = shape.value
  return axes.map(axis => ({
    label: axisLabels[axis] ?? '',
    name: `Rotation ${axisLabels[axis]}`,
    value: rotation[axis],
    unit: '°',
    guide: { axis, isAlongShape: false },
    percentOf: undefined,
    createCommand: value => ({
      type: 'setRotation',
      payload: { id, axis, value },
    }),
    ...createFormula(turnNames[axis]),
  }))
})

const shapeFields = computed(() =>
  shape.value === undefined
    ? { sizes: [], edges: [] }
    : listShapeFields(shape.value, createFormula),
)

const sections = computed(() =>
  [
    { title: 'Position', fields: positionFields.value },
    { title: 'Size', fields: shapeFields.value.sizes },
    { title: 'Rotation', fields: rotationFields.value },
    { title: 'Edge radius', fields: shapeFields.value.edges },
  ].filter(section => section.fields.length > 0),
)

/** A lone shape's field keeps its formula; a group or several layers take one once, as a number. */
function createFormula(
  field: FormulaField | undefined,
  isShown = true,
): Pick<Field, 'formula' | 'createFormulaCommand' | 'checkFormula'> {
  const id = shape.value?.id
  if (id === undefined || field === undefined)
    return {
      formula: undefined,
      createFormulaCommand: undefined,
      checkFormula: undefined,
    }
  return {
    formula: isShown ? shape.value?.formulas[field] : undefined,
    createFormulaCommand: text => ({
      type: 'setFormula',
      payload: { id, field, text },
    }),
    checkFormula: text => checkFormula(props.doc, id, field, text),
  }
}

function evaluateField(field: Field, text: string) {
  if (isFormula(text) && field.checkFormula !== undefined)
    return field.checkFormula(text)
  return evaluateExpression(text, {
    ...context.value,
    current: field.value,
    percentOf: field.percentOf,
  })
}

function changeFormula(field: Field, text: string, value: number) {
  emit(
    'change',
    field.createFormulaCommand?.(text) ?? field.createCommand(value),
  )
}
</script>

<template>
  <section
    aria-label="Properties"
    class="flex flex-col gap-4 overflow-y-auto border-l border-border bg-background p-3 text-sm"
  >
    <p v-if="selection.length === 0" class="text-muted-foreground">
      Select a layer to see its size and position.
    </p>
    <template v-else>
      <h2 class="truncate font-medium">{{ title }}</h2>
      <RoleSwitch
        v-if="role !== undefined"
        :role="role === 'mixed' ? undefined : role"
        :disabled="!canEdit"
        @change="
          chosen =>
            emit('change', {
              type: 'setRole',
              payload: { ids: [...selection], role: chosen },
            })
        "
      />
      <div
        v-for="section in sections"
        :key="section.title"
        class="flex flex-col gap-1.5"
      >
        <h3 class="text-xs font-medium text-muted-foreground">
          {{ section.title }}
        </h3>
        <div class="flex flex-col gap-1.5">
          <NumberField
            v-for="field in section.fields"
            :key="`${selection.join()} ${field.name}`"
            :label="field.label"
            :name="field.name"
            :value="field.value"
            :formula="field.formula"
            :unit="field.unit"
            :axis="field.guide?.axis"
            :disabled="!canEdit"
            :evaluate="text => evaluateField(field, text)"
            :words="words"
            @preview="value => emit('preview', field.createCommand(value))"
            @change="value => emit('change', field.createCommand(value))"
            @change-formula="(text, value) => changeFormula(field, text, value)"
            @cancel="emit('preview', undefined)"
            @hover="
              isHovered => emit('showAxis', isHovered ? field.guide : undefined)
            "
          />
        </div>
      </div>
    </template>
    <VariablesSection
      class="mt-auto border-t border-border pt-3"
      :doc="doc"
      :can-edit="canEdit"
      @change="command => emit('change', command)"
      @preview="command => emit('preview', command)"
    />
  </section>
</template>
