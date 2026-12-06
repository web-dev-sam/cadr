import { onWatcherCleanup, toValue, watch } from 'vue'
import type { MaybeRefOrGetter } from 'vue'

import { useElementSize } from '@vueuse/core'

import type { Doc, Id } from '../../document/types'
import type { MeshBuffers } from '../../kernel/api'
import { createViewport } from '../../viewport/createViewport'
import type { Viewport, ViewportEvents } from '../../viewport/createViewport'
import type { AxisGuide } from '../../viewport/moveTool'
import { useNavigationKeys } from './useNavigationKeys'

type ViewportOptions = ViewportEvents & {
  canvas: MaybeRefOrGetter<HTMLCanvasElement | null>
  doc: MaybeRefOrGetter<Doc>
  meshes: MaybeRefOrGetter<Record<Id, MeshBuffers>>
  selection: MaybeRefOrGetter<readonly Id[]>
  isEditing: MaybeRefOrGetter<boolean>
}

/** Runs a viewport on the canvas while it is mounted: size, document, selection, mode and keyboard navigation. */
export const useViewport = ({
  canvas,
  doc,
  meshes,
  selection,
  isEditing,
  ...events
}: ViewportOptions) => {
  let viewport: Viewport | undefined
  const { width, height } = useElementSize(canvas)

  watch(
    () => toValue(canvas),
    target => {
      if (target === null) return
      const created = createViewport(target, events)
      created.resize(width.value, height.value)
      created.showDocument(toValue(doc))
      created.showMeshes(toValue(meshes))
      created.showSelection(toValue(selection), toValue(isEditing))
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
    () => toValue(doc),
    shown => viewport?.showDocument(shown),
  )

  watch(
    () => toValue(meshes),
    shown => viewport?.showMeshes(shown),
  )

  watch(
    () => [toValue(selection), toValue(isEditing)] as const,
    ([ids, isEditMode]) => viewport?.showSelection(ids, isEditMode),
  )

  const focusAll = () => viewport?.focusAll()
  useNavigationKeys({
    focusAll,
    frameSelection: () => viewport?.frameSelection(),
    orbitBy: (azimuth, polar) => viewport?.orbitBy(azimuth, polar),
    zoomBy: factor => viewport?.zoomBy(factor),
  })

  return {
    focusAll,
    focusLayer: (id: Id) => viewport?.focusLayer(id),
    followSelection: () => viewport?.followSelection(),
    findDropPoint: () => viewport?.findDropPoint(),
    startMove: () => viewport?.startMove() ?? false,
    cancelMove: () => viewport?.cancelMove(),
    showAxis: (guide: AxisGuide | undefined) => viewport?.showAxis(guide),
    showHovered: (id: Id | undefined) => viewport?.showHovered(id),
  }
}
