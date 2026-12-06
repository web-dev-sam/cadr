import { computed, onScopeDispose, shallowRef, toValue, watch } from 'vue'
import type { MaybeRefOrGetter } from 'vue'

import type { Doc, Id } from '../../document/types'
import type { MeshRequest, PrintPart, SizedMesh } from '../../kernel/api'
import { planCuts } from '../../kernel/planCuts'
import { startKernel } from '../../kernel/startKernel'

export type KernelStatus =
  | { phase: 'loading' | 'ready' }
  | { phase: 'failed'; message: string }

/**
 * Meshes for the document's shapes, kept by what they were built from: only a shape whose primitive,
 * size, edge radius or cutting holes changed is built again, one batch at a time, so a dragged size
 * skips the values it passed while the worker was busy.
 */
export const useKernelMeshes = (doc: MaybeRefOrGetter<Doc>) => {
  const meshes = shallowRef<Record<Id, SizedMesh>>({})
  const status = shallowRef<KernelStatus>({ phase: 'loading' })
  const isLoaded = shallowRef(false)
  const { kernel, stop } = startKernel()
  onScopeDispose(stop)
  const built = new Map<string, SizedMesh>()
  let isBuilding = false

  const shapes = computed(() =>
    Object.entries(planCuts(toValue(doc))).map(([id, request]) => ({
      id,
      request,
      key: JSON.stringify(request),
    })),
  )

  // A shape shows its last mesh until the one for its new size arrives, so it never blinks out.
  const showBuilt = () => {
    const next: Record<Id, SizedMesh> = {}
    for (const { id, key } of shapes.value) {
      const mesh = built.get(key) ?? meshes.value[id]
      if (mesh !== undefined) next[id] = mesh
    }
    const ids = Object.keys(next)
    const isSame =
      ids.length === Object.keys(meshes.value).length &&
      ids.every(id => next[id] === meshes.value[id])
    if (!isSame) meshes.value = next
    const used = new Set(shapes.value.map(shape => shape.key))
    for (const key of built.keys()) {
      if (!used.has(key)) built.delete(key)
    }
  }

  const buildMissing = async (): Promise<void> => {
    if (isBuilding || !isLoaded.value) return
    const missing = [
      ...new Map<string, MeshRequest>(
        shapes.value
          .filter(shape => !built.has(shape.key))
          .map(shape => [shape.key, shape.request]),
      ),
    ]
    if (missing.length === 0) return
    isBuilding = true
    try {
      const results = await kernel.buildShapes(
        missing.map(([, request]) => request),
      )
      missing.forEach(([key, request], index) => {
        const buffers = results[index]
        if (buffers !== undefined)
          built.set(key, { buffers, builtSize: request.geometry.size })
      })
      status.value = { phase: 'ready' }
    } finally {
      isBuilding = false
    }
    showBuilt()
    await buildMissing()
  }

  const fail = (error: unknown) => {
    status.value = { phase: 'failed', message: String(error) }
  }

  watch(
    [shapes, isLoaded],
    () => {
      showBuilt()
      buildMissing().catch(fail)
    },
    { immediate: true },
  )

  kernel.load().then(() => {
    isLoaded.value = true
    status.value = { phase: 'ready' }
  }, fail)

  return {
    meshes,
    status,
    buildPrint: (objects: PrintPart[][]) => kernel.buildPrint(objects),
  }
}
