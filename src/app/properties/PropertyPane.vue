<script setup lang="ts">
import { computed } from 'vue'

import type { Command } from '../../document/commands'
import { listWithin, measureBounds } from '../../document/tree'
import type { Axis, Doc, Id, Role, Vec3 } from '../../document/types'
import type { AxisGuide } from '../../viewport/moveTool'
import NumberField from './NumberField.vue'
import RoleSwitch from './RoleSwitch.vue'

type Field = {
  label: string
  name: string
  value: number
  unit: 'mm' | '°'
  /** The axis the viewport draws while the field is hovered. */
  guide: AxisGuide | undefined
  /** What `50%` typed into the field is half of: the size along the field's axis. */
  percentOf: number | undefined
  /** The command that sets this field to `value`; the same one previews and keeps it. */
  createCommand: (value: number) => Command
}

const axes: Axis[] = [0, 1, 2]
const axisLabels = ['X', 'Y', 'Z']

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

const positionFields = computed((): Field[] => {
  const bounds = measureBounds(props.doc, props.selection)
  if (bounds === undefined) return []
  const ids = [...props.selection]
  return axes.map(axis => ({
    label: axisLabels[axis] ?? '',
    name: `Position ${axisLabels[axis]}`,
    value: bounds.anchor[axis] + (props.moveOffset?.[axis] ?? 0),
    unit: 'mm',
    guide: { axis, isAlongShape: false },
    percentOf: bounds.size[axis],
    createCommand: value => ({
      type: 'setPosition',
      payload: { ids, axis, value },
    }),
  }))
})

// A sphere's radius runs every way, so it has no axis to show. The document keeps diameters; the
// pane shows a round shape's radius, half of it.
const sizeFields = computed((): Field[] => {
  if (shape.value === undefined) return []
  const { id, primitive, size } = shape.value
  const createField = (
    label: string,
    name: string,
    axis: Axis,
    share = 1,
  ): Field => ({
    label,
    name,
    value: size[axis] * share,
    unit: 'mm',
    guide: primitive === 'sphere' ? undefined : { axis, isAlongShape: true },
    percentOf: size[axis] * share,
    createCommand: value => ({
      type: 'setSize',
      payload: { id, axis, value: value / share },
    }),
  })
  if (primitive === 'sphere') return [createField('R', 'Radius', 0, 0.5)]
  if (primitive === 'cylinder')
    return [createField('R', 'Radius', 0, 0.5), createField('H', 'Height', 2)]
  return [
    createField('W', 'Width', 0),
    createField('D', 'Depth', 1),
    createField('H', 'Height', 2),
  ]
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
  }))
})

const edgeFields = computed((): Field[] => {
  if (shape.value === undefined || shape.value.primitive === 'sphere') return []
  const { id, edgeRadius } = shape.value
  return [
    {
      label: 'R',
      name: 'Edge radius',
      value: edgeRadius,
      unit: 'mm',
      guide: undefined,
      percentOf: undefined,
      createCommand: radius => ({
        type: 'setEdgeRadius',
        payload: { id, radius },
      }),
    },
  ]
})

const sections = computed(() =>
  [
    { title: 'Position', fields: positionFields.value },
    { title: 'Size', fields: sizeFields.value },
    { title: 'Rotation', fields: rotationFields.value },
    { title: 'Edge radius', fields: edgeFields.value },
  ].filter(section => section.fields.length > 0),
)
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
            :key="field.name"
            :label="field.label"
            :name="field.name"
            :value="field.value"
            :unit="field.unit"
            :axis="field.guide?.axis"
            :percent-of="field.percentOf"
            :disabled="!canEdit"
            @preview="value => emit('preview', field.createCommand(value))"
            @change="value => emit('change', field.createCommand(value))"
            @cancel="emit('preview', undefined)"
            @hover="
              isHovered => emit('showAxis', isHovered ? field.guide : undefined)
            "
          />
        </div>
      </div>
    </template>
  </section>
</template>
