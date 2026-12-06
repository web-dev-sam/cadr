import type { Vec3 } from '../document/types'

/** A printer's build volume in mm: width and depth of the bed, and the highest it prints. */
export type Printer = { name: string; bed: Vec3 }

export const customPrinterName = 'Custom size'

export const printers: Printer[] = [
  { name: 'Bambu Lab A1, P1S, X1C', bed: [256, 256, 256] },
  { name: 'Bambu Lab A1 mini', bed: [180, 180, 180] },
  { name: 'Prusa MK4, MK3S', bed: [250, 210, 220] },
  { name: 'Prusa Core One', bed: [250, 220, 270] },
  { name: 'Prusa MINI', bed: [180, 180, 180] },
  { name: 'Creality Ender-3, K1', bed: [220, 220, 250] },
  { name: 'Voron 2.4 (350)', bed: [350, 350, 340] },
]

export const defaultPrinter: Printer = {
  name: 'Bambu Lab A1, P1S, X1C',
  bed: [256, 256, 256],
}

const isSize = (value: unknown): value is Vec3 =>
  Array.isArray(value) &&
  value.length === 3 &&
  value.every(size => typeof size === 'number' && size > 0)

export const readPrinter = (text: string): Printer => {
  try {
    const parsed: unknown = JSON.parse(text)
    if (typeof parsed !== 'object' || parsed === null) return defaultPrinter
    const name = 'name' in parsed ? parsed.name : undefined
    const bed = 'bed' in parsed ? parsed.bed : undefined
    return typeof name === 'string' && isSize(bed)
      ? { name, bed }
      : defaultPrinter
  } catch {
    return defaultPrinter
  }
}
