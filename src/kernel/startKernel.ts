import { wrap } from 'comlink'

import type { KernelApi } from './api'

export const startKernel = () => {
  const worker = new Worker(new URL('./worker.ts', import.meta.url), {
    type: 'module',
  })
  return { kernel: wrap<KernelApi>(worker), stop: () => worker.terminate() }
}
