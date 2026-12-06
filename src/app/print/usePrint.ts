import { computed, shallowRef, toValue } from 'vue'
import type { MaybeRefOrGetter } from 'vue'

import { useLocalStorage } from '@vueuse/core'

import type { Doc } from '../../document/types'
import type { MeshBuffers, PrintPart } from '../../kernel/api'
import { writeGlb } from '../../print/gltf'
import { planExport } from '../../print/planExport'
import { defaultPrinter, readPrinter } from '../../print/printers'
import type { Printer } from '../../print/printers'
import { writeStl } from '../../print/stl'
import { writeThreeMf } from '../../print/threeMf'

export type ExportFormat = 'stl' | '3mf' | 'glb'

type PrintOptions = {
  doc: MaybeRefOrGetter<Doc>
  buildPrint: (objects: PrintPart[][]) => Promise<MeshBuffers[]>
}

const mimeTypes: Record<ExportFormat, string> = {
  stl: 'model/stl',
  '3mf': 'model/3mf',
  glb: 'model/gltf-binary',
}

/** The chosen printer, kept in the browser, and the plate exported as STL or 3MF for it, or glTF for 3D apps. */
export const usePrint = ({ doc, buildPrint }: PrintOptions) => {
  const printer = useLocalStorage<Printer>('cadr.printer', defaultPrinter, {
    serializer: { read: readPrinter, write: JSON.stringify },
  })
  const exporting = shallowRef<ExportFormat>()
  const failure = shallowRef<string>()

  const objects = computed(() => planExport(toValue(doc)))
  const canExport = computed(() => objects.value.length > 0)

  async function exportPlate(format: ExportFormat) {
    if (exporting.value !== undefined || !canExport.value) return
    exporting.value = format
    failure.value = undefined
    try {
      const planned = objects.value
      const meshes = await buildPrint(planned.map(object => object.parts))
      const [width, depth] = printer.value.bed
      const named = planned.flatMap(({ name }, index) => {
        const mesh = meshes[index]
        return mesh === undefined ? [] : [{ name, mesh }]
      })
      const bytes =
        format === 'stl'
          ? writeStl(meshes)
          : format === 'glb'
            ? writeGlb(named)
            : writeThreeMf(named, [width / 2, depth / 2, 0])
      const [only] = planned
      const name =
        planned.length === 1 && only !== undefined ? only.name : 'cadr plate'
      saveFile(
        bytes,
        `${name.replace(/[\\/:*?"<>|]/g, '-')}.${format}`,
        mimeTypes[format],
      )
    } catch (error) {
      failure.value = `Export failed: ${String(error)}`
    } finally {
      exporting.value = undefined
    }
  }

  return { printer, exporting, failure, canExport, exportPlate }
}

function saveFile(bytes: Uint8Array, name: string, type: string) {
  const { buffer, byteOffset, byteLength } = bytes
  if (!(buffer instanceof ArrayBuffer)) return
  const part = new Uint8Array(buffer, byteOffset, byteLength)
  const url = URL.createObjectURL(new Blob([part], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 0)
}
