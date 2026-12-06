<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'

import { useElementSize, useParentElement } from '@vueuse/core'

import { measureBounds } from '../document/tree'
import type { Axis, Doc, Primitive, ShapeLayer } from '../document/types'
import type { Inspected } from '../viewport/createViewport'

type Item = { label: string; colour: string; value: number }

const cursorGap = 14
const axisColours = ['text-axis-x', 'text-axis-y', 'text-axis-z']
const axisLabels = ['X', 'Y', 'Z']
const sizeFields: Record<
  Primitive,
  { label: string; axis: Axis; share: number }[]
> = {
  box: [
    { label: 'W', axis: 0, share: 1 },
    { label: 'D', axis: 1, share: 1 },
    { label: 'H', axis: 2, share: 1 },
  ],
  cylinder: [
    { label: 'R', axis: 0, share: 0.5 },
    { label: 'H', axis: 2, share: 1 },
  ],
  sphere: [{ label: 'R', axis: 0, share: 0.5 }],
}

const props = defineProps<{ doc: Doc; inspected: Inspected }>()

const { width: parentWidth } = useElementSize(useParentElement())

const boxRef = useTemplateRef<HTMLElement>('box')
const { width, height } = useElementSize(boxRef, undefined, {
  box: 'border-box',
})

const layer = computed(() => props.doc.nodes[props.inspected.id])
const sections = computed(() => {
  const anchor = measureBounds(props.doc, [props.inspected.id])?.anchor
  const shape = layer.value?.kind === 'shape' ? layer.value : undefined
  return [
    { title: 'Position', items: anchor && listAxes(anchor), unit: '' },
    { title: 'Size', items: shape && listSizes(shape), unit: '' },
    { title: 'Rotation', items: shape && listAxes(shape.rotation), unit: '°' },
  ].flatMap(({ items, ...section }) =>
    items === undefined ? [] : [{ ...section, items }],
  )
})
// Above and to the right of the cursor; flipped when that would leave the view.
const placement = computed(() => {
  const { x, y } = props.inspected
  const right = x + cursorGap
  const above = y - cursorGap - height.value
  return {
    left: `${right + width.value > parentWidth.value ? x - cursorGap - width.value : right}px`,
    top: `${above < 0 ? y + cursorGap : above}px`,
  }
})

function listAxes(values: readonly number[]): Item[] {
  return values.map((value, axis) => ({
    label: axisLabels[axis] ?? '',
    colour: axisColours[axis] ?? '',
    value: Number(value.toFixed(2)),
  }))
}

// The same sizes the property pane shows: a round shape's radius, not its diameter.
function listSizes({ primitive, size }: ShapeLayer): Item[] {
  return sizeFields[primitive].map(({ label, axis, share }) => ({
    label,
    colour: 'text-muted-foreground',
    value: Number((size[axis] * share).toFixed(2)),
  }))
}
</script>

<template>
  <div
    v-if="layer !== undefined"
    ref="box"
    role="status"
    :aria-label="`${layer.name} position, size and rotation`"
    class="pointer-events-none absolute rounded-md border border-border bg-background/90 px-2.5 py-1.5 text-xs shadow-md backdrop-blur"
    :style="placement"
  >
    <p class="mb-1 font-medium text-foreground">{{ layer.name }}</p>
    <dl
      class="grid grid-cols-[auto_repeat(3,minmax(3.5rem,auto))] gap-x-2 gap-y-0.5"
    >
      <template v-for="section in sections" :key="section.title">
        <dt class="col-start-1 text-muted-foreground">{{ section.title }}</dt>
        <dd
          v-for="item in section.items"
          :key="item.label"
          class="text-foreground tabular-nums"
        >
          <span :class="item.colour">{{ item.label }}</span>
          {{ item.value }}{{ section.unit }}
        </dd>
      </template>
    </dl>
  </div>
</template>
