import { onScopeDispose, shallowRef } from 'vue'
import type { ShallowRef } from 'vue'

import type { MeshBuffers } from '../../kernel/api'
import { startKernel } from '../../kernel/startKernel'

export type KernelStatus =
  | { phase: 'loading' }
  | { phase: 'building'; loadSeconds: number }
  | {
      phase: 'shown'
      loadSeconds: number
      buildSeconds: number
      pageSeconds: number
    }
  | { phase: 'failed'; message: string }

/** Starts the kernel worker, builds the test box once, and times each step. */
export const useKernelBox = (): {
  mesh: Readonly<ShallowRef<MeshBuffers | undefined>>
  status: Readonly<ShallowRef<KernelStatus>>
} => {
  const mesh = shallowRef<MeshBuffers>()
  const status = shallowRef<KernelStatus>({ phase: 'loading' })
  const { kernel, stop } = startKernel()
  onScopeDispose(stop)

  const measureSeconds = async <Result>(step: () => Promise<Result>) => {
    const start = performance.now()
    const result = await step()
    return { result, seconds: (performance.now() - start) / 1000 }
  }

  const loadAndBuild = async () => {
    const loaded = await measureSeconds(() => kernel.load())
    status.value = { phase: 'building', loadSeconds: loaded.seconds }
    const built = await measureSeconds(() => kernel.buildBox())
    mesh.value = built.result
    status.value = {
      phase: 'shown',
      loadSeconds: loaded.seconds,
      buildSeconds: built.seconds,
      pageSeconds: performance.now() / 1000,
    }
  }

  loadAndBuild().catch((error: unknown) => {
    status.value = { phase: 'failed', message: String(error) }
  })

  return { mesh, status }
}
