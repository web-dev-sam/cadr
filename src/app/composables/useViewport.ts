import { nextTick, onWatcherCleanup, toValue, watch } from 'vue'
import type { MaybeRefOrGetter } from 'vue'

import { useElementSize } from '@vueuse/core'

import type { Doc, Id, Vec3 } from '../../document/types'
import type { SizedMesh } from '../../kernel/api'
import { createViewport } from '../../viewport/createViewport'
import type { Viewport, ViewportEvents } from '../../viewport/createViewport'
import type { AxisGuide } from '../../viewport/moveTool'
import { useNavigationKeys } from './useNavigationKeys'

type ViewportOptions = ViewportEvents & {
  canvas: MaybeRefOrGetter<HTMLCanvasElement | null>
  doc: MaybeRefOrGetter<Doc>
  meshes: MaybeRefOrGetter<Record<Id, SizedMesh>>
  selection: MaybeRefOrGetter<readonly Id[]>
  isEditing: MaybeRefOrGetter<boolean>
  bed: MaybeRefOrGetter<Vec3>
}

/** Runs a viewport on the canvas while it is mounted: size, bed, document, selection, mode and keyboard navigation. */
export const useViewport = ({
  canvas,
  doc,
  meshes,
  selection,
  isEditing,
  bed,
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
      created.showBed(toValue(bed))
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

  // Another document's first meshes may arrive later than the document; the camera waits for them.
  let isAwaitingFocus = false
  const focusOnceShown = () => {
    const shown = toValue(meshes)
    const ids = Object.keys(toValue(doc).nodes)
    if (!isAwaitingFocus || (ids.length > 0 && !ids.some(id => id in shown)))
      return
    isAwaitingFocus = false
    viewport?.focusAll()
  }

  watch(
    () => toValue(meshes),
    shown => {
      viewport?.showMeshes(shown)
      focusOnceShown()
    },
  )

  watch(
    () => toValue(bed),
    shown => viewport?.showBed(shown),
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
    /** Frames everything once the document now shown is drawn. */
    focusAllWhenShown: async () => {
      isAwaitingFocus = true
      await nextTick()
      focusOnceShown()
    },
    focusAll,
    focusLayer: (id: Id) => viewport?.focusLayer(id),
    followSelection: () => viewport?.followSelection(),
    startMove: () => viewport?.startMove() ?? false,
    cancelMove: () => viewport?.cancelMove(),
    showAxis: (guide: AxisGuide | undefined) => viewport?.showAxis(guide),
    showHovered: (id: Id | undefined) => viewport?.showHovered(id),
  }
}
