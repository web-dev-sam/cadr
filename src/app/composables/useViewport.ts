import { onWatcherCleanup, toValue, watch } from 'vue'
import type { MaybeRefOrGetter } from 'vue'

import { useElementSize } from '@vueuse/core'

import type { MeshBuffers } from '../../kernel/api'
import { createViewport } from '../../viewport/createViewport'
import type { Viewport } from '../../viewport/createViewport'
import { useNavigationKeys } from './useNavigationKeys'

type ViewportOptions = {
  canvas: MaybeRefOrGetter<HTMLCanvasElement | null>
  meshes: MaybeRefOrGetter<MeshBuffers[]>
  isFocusShown: MaybeRefOrGetter<boolean>
  onFocus: (isShape: boolean) => void
  onPlace: () => void
}

/** Runs a viewport on the canvas while it is mounted: size, models and keyboard navigation. */
export const useViewport = ({
  canvas,
  meshes,
  isFocusShown,
  onFocus,
  onPlace,
}: ViewportOptions) => {
  let viewport: Viewport | undefined
  const { width, height } = useElementSize(canvas)

  watch(
    () => toValue(canvas),
    target => {
      if (target === null) return
      const created = createViewport(target, { onFocus, onPlace })
      created.resize(width.value, height.value)
      created.showMeshes(toValue(meshes))
      created.showFocus(toValue(isFocusShown))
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
    () => toValue(meshes),
    shown => viewport?.showMeshes(shown),
  )

  watch(
    () => toValue(isFocusShown),
    isShown => viewport?.showFocus(isShown),
  )

  const focusAll = () => viewport?.focusAll()
  useNavigationKeys({
    focusAll,
    orbitBy: (azimuth, polar) => viewport?.orbitBy(azimuth, polar),
    zoomBy: factor => viewport?.zoomBy(factor),
  })

  return {
    focusAll,
    startMove: () => viewport?.startMove() ?? false,
    cancelMove: () => viewport?.cancelMove(),
  }
}
