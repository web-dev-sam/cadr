import { computed, onScopeDispose, shallowRef, toValue, watch } from 'vue'
import type { MaybeRefOrGetter } from 'vue'

import { isShape } from '../../document/tree'
import type { Doc, Id } from '../../document/types'
import type { MeshBuffers, ShapeGeometry } from '../../kernel/api'
import {
  createRequestNumber,
  isLatest,
  noRequest,
} from '../../kernel/latestRequest'
import { startKernel } from '../../kernel/startKernel'

export type KernelStatus =
  | { phase: 'loading' | 'ready' }
  | { phase: 'failed'; message: string }

/** Builds a mesh for every shape in the worker; moving, renaming or hiding a shape builds nothing. */
export const useKernelMeshes = (doc: MaybeRefOrGetter<Doc>) => {
  const meshes = shallowRef<Record<Id, MeshBuffers>>({})
  const status = shallowRef<KernelStatus>({ phase: 'loading' })
  const isLoaded = shallowRef(false)
  const { kernel, stop } = startKernel()
  onScopeDispose(stop)
  let latest = noRequest

  const shapes = computed(() =>
    Object.values(toValue(doc).nodes)
      .filter(isShape)
      .map(({ id, primitive, size }): ShapeGeometry => ({
        id,
        primitive,
        size,
      })),
  )
  const geometryKey = computed(() => JSON.stringify(shapes.value))

  const fail = (error: unknown) => {
    status.value = { phase: 'failed', message: String(error) }
  }

  const buildMeshes = async (request: number) => {
    const built = await kernel.buildShapes(shapes.value)
    if (isLatest(latest, request)) meshes.value = built
  }

  watch(
    [geometryKey, isLoaded],
    ([, loaded]) => {
      if (!loaded) return
      latest = createRequestNumber(latest)
      buildMeshes(latest).catch(fail)
    },
    { immediate: true },
  )

  kernel.load().then(() => {
    isLoaded.value = true
    status.value = { phase: 'ready' }
  }, fail)

  return { meshes, status }
}
