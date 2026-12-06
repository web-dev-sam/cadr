import { onScopeDispose, shallowRef } from 'vue'
import type { ShallowRef } from 'vue'

import type { MeshBuffers } from '../../kernel/api'
import { startKernel } from '../../kernel/startKernel'

export type SceneStatus =
  | { phase: 'loading' | 'building' | 'ready' }
  | { phase: 'failed'; message: string }

/** Starts the kernel worker and builds the camera test scene once. */
export const useTestScene = (): {
  meshes: Readonly<ShallowRef<MeshBuffers[]>>
  status: Readonly<ShallowRef<SceneStatus>>
} => {
  const meshes = shallowRef<MeshBuffers[]>([])
  const status = shallowRef<SceneStatus>({ phase: 'loading' })
  const { kernel, stop } = startKernel()
  onScopeDispose(stop)

  const loadAndBuild = async () => {
    await kernel.load()
    status.value = { phase: 'building' }
    meshes.value = await kernel.buildTestScene()
    status.value = { phase: 'ready' }
  }

  loadAndBuild().catch((error: unknown) => {
    status.value = { phase: 'failed', message: String(error) }
  })

  return { meshes, status }
}
