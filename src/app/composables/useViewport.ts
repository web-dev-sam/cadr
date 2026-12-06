import { onWatcherCleanup, toValue, watch } from 'vue'
import type { MaybeRefOrGetter } from 'vue'

import { useElementSize } from '@vueuse/core'

import type { MeshBuffers } from '../../kernel/api'
import { createViewport } from '../../viewport/createViewport'
import type { Viewport } from '../../viewport/createViewport'

/** Runs a viewport on the canvas while it is mounted and keeps it sized and showing `mesh`. */
export const useViewport = (
  canvas: MaybeRefOrGetter<HTMLCanvasElement | null>,
  mesh: MaybeRefOrGetter<MeshBuffers | undefined>,
) => {
  let viewport: Viewport | undefined
  const { width, height } = useElementSize(canvas)

  watch(
    () => toValue(canvas),
    target => {
      if (target === null) return
      const created = createViewport(target)
      created.resize(width.value, height.value)
      const shown = toValue(mesh)
      if (shown !== undefined) created.showMesh(shown)
      viewport = created
      onWatcherCleanup(() => {
        created.dispose()
        viewport = undefined
      })
    },
    { immediate: true, flush: 'post' },
  )

  watch([width, height], ([newWidth, newHeight]) => {
    viewport?.resize(newWidth, newHeight)
  })

  watch(
    () => toValue(mesh),
    shown => {
      if (shown !== undefined) viewport?.showMesh(shown)
    },
  )
}
