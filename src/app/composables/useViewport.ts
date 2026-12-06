import { onWatcherCleanup, toValue, watch } from 'vue'
import type { MaybeRefOrGetter } from 'vue'

import { useElementSize } from '@vueuse/core'

import type { Doc, Id, Vec3 } from '../../document/types'
import type { MeshBuffers } from '../../kernel/api'
import { createViewport } from '../../viewport/createViewport'
import type { Viewport } from '../../viewport/createViewport'
import { useNavigationKeys } from './useNavigationKeys'

type ViewportOptions = {
  canvas: MaybeRefOrGetter<HTMLCanvasElement | null>
  doc: MaybeRefOrGetter<Doc>
  meshes: MaybeRefOrGetter<Record<Id, MeshBuffers>>
  selection: MaybeRefOrGetter<readonly Id[]>
  isSelectionShown: MaybeRefOrGetter<boolean>
  onPick: (id: Id | undefined) => void
  onMove: (ids: Id[], offset: Vec3) => void
}

/** Runs a viewport on the canvas while it is mounted: size, document, selection and keyboard navigation. */
export const useViewport = ({
  canvas,
  doc,
  meshes,
  selection,
  isSelectionShown,
  onPick,
  onMove,
}: ViewportOptions) => {
  let viewport: Viewport | undefined
  const { width, height } = useElementSize(canvas)

  watch(
    () => toValue(canvas),
    target => {
      if (target === null) return
      const created = createViewport(target, { onPick, onMove })
      created.resize(width.value, height.value)
      created.showDocument(toValue(doc))
      created.showMeshes(toValue(meshes))
      created.showSelection(toValue(selection), toValue(isSelectionShown))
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
    () => [toValue(selection), toValue(isSelectionShown)] as const,
    ([ids, isShown]) => viewport?.showSelection(ids, isShown),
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
    startMove: () => viewport?.startMove() ?? false,
    cancelMove: () => viewport?.cancelMove(),
  }
}
