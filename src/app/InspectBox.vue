<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'

import { useElementSize, useParentElement } from '@vueuse/core'

import { measureBounds } from '../document/tree'
import type { Doc } from '../document/types'
import type { Inspected } from '../viewport/createViewport'

const cursorGap = 14
const axisRows = [
  { label: 'X', colour: 'text-axis-x' },
  { label: 'Y', colour: 'text-axis-y' },
  { label: 'Z', colour: 'text-axis-z' },
]

const props = defineProps<{ doc: Doc; inspected: Inspected }>()

const { width: parentWidth } = useElementSize(useParentElement())

const boxRef = useTemplateRef<HTMLElement>('box')
const { width, height } = useElementSize(boxRef, undefined, {
  box: 'border-box',
})

const layer = computed(() => props.doc.nodes[props.inspected.id])
const sections = computed(() => {
  const anchor = measureBounds(props.doc, [props.inspected.id])?.anchor
  const rotation =
    layer.value?.kind === 'shape' ? layer.value.rotation : undefined
  return [
    { title: 'Position', values: anchor, unit: '' },
    { title: 'Rotation', values: rotation, unit: '°' },
  ].flatMap(({ values, ...section }) =>
    values === undefined
      ? []
      : [{ ...section, values: values.map(value => Number(value.toFixed(2))) }],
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
</script>

<template>
  <div
    v-if="layer !== undefined"
    ref="box"
    role="status"
    :aria-label="`${layer.name} position and rotation`"
    class="pointer-events-none absolute rounded-md border border-border bg-background/90 px-2.5 py-1.5 text-xs shadow-md backdrop-blur"
    :style="placement"
  >
    <p class="mb-1 font-medium text-foreground">{{ layer.name }}</p>
    <dl
      class="grid grid-cols-[auto_repeat(3,minmax(3.5rem,auto))] gap-x-2 gap-y-0.5"
    >
      <template v-for="section in sections" :key="section.title">
        <dt class="text-muted-foreground">{{ section.title }}</dt>
        <dd
          v-for="(value, axis) in section.values"
          :key="axis"
          class="text-foreground tabular-nums"
        >
          <span :class="axisRows[axis]?.colour">{{
            axisRows[axis]?.label
          }}</span>
          {{ value }}{{ section.unit }}
        </dd>
      </template>
    </dl>
  </div>
</template>
