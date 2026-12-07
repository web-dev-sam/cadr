import type { Axis, FormulaField, Primitive, ShapeLayer, Vec3 } from '../types'
import { measureInradius, measurePrismApothem } from './corners'

type SizeField = {
  label: string
  name: string
  field: FormulaField
  axis: Axis
  /** What the field shows of the size: half, for a radius. */
  share: number
}
type DetailField = Omit<SizeField, 'axis'> & {
  unit: 'mm' | undefined
  first: number
}
type Sized = Pick<ShapeLayer, 'size' | 'detail'>

type ShapeKind = {
  name: string
  size: Vec3
  sizes: SizeField[]
  /** Sides that always change together: a round shape's width and depth, every side of a sphere. */
  linked: Axis[][]
  detail: DetailField | undefined
  /** The largest edge radius before the rounded edges meet; shapes without edges have none. */
  measureEdgeLimit: ((shape: Sized) => number) | undefined
}

const width: SizeField = {
  label: 'W',
  name: 'Width',
  field: 'width',
  axis: 0,
  share: 1,
}
const depth: SizeField = {
  label: 'D',
  name: 'Depth',
  field: 'depth',
  axis: 1,
  share: 1,
}
const height: SizeField = {
  label: 'H',
  name: 'Height',
  field: 'height',
  axis: 2,
  share: 1,
}
const radius: SizeField = {
  label: 'R',
  name: 'Radius',
  field: 'radius',
  axis: 0,
  share: 0.5,
}
const cube: Vec3 = [20, 20, 20]
const sides = [width, depth, height]
const separate: Axis[][] = [[0], [1], [2]]
const round: Axis[][] = [[0, 1], [2]]
const sideCount = {
  label: 'N',
  name: 'Sides',
  field: 'sides',
  share: 1,
  unit: undefined,
} satisfies Omit<DetailField, 'first'>

const measureConeLimit = ({ size: [bottom, , tall], detail }: Sized) => {
  const [wide, narrow] = [Math.max(bottom, detail), Math.min(bottom, detail)]
  const inradius =
    wide === narrow
      ? wide / 2
      : measureInradius(wide, (tall * wide) / (wide - narrow))
  return Math.min(tall / 2, inradius)
}

const createKind = (
  name: string,
  sizes: SizeField[],
  more: Partial<Omit<ShapeKind, 'name' | 'sizes'>> = {},
): ShapeKind => ({
  name,
  size: cube,
  sizes,
  linked: sizes.includes(radius) ? round : separate,
  detail: undefined,
  measureEdgeLimit: undefined,
  ...more,
})

export const shapeKinds: Record<Primitive, ShapeKind> = {
  box: createKind('Box', sides, {
    measureEdgeLimit: ({ size }) => Math.min(...size) / 2,
  }),
  cylinder: createKind('Cylinder', [radius, height], {
    measureEdgeLimit: ({ size: [across, , tall] }) =>
      Math.min(across, tall) / 2,
  }),
  sphere: createKind('Sphere', [radius], { linked: [[0, 1, 2]] }),
  ellipsoid: createKind('Ellipsoid', sides, { size: [20, 16, 12] }),
  dome: createKind('Dome', [radius, height], { size: [20, 20, 10] }),
  wedge: createKind('Wedge', sides, {
    measureEdgeLimit: ({ size: [run, deep, rise] }) =>
      Math.min(deep / 2, (run + rise - Math.hypot(run, rise)) / 2),
  }),
  pyramid: createKind('Pyramid', sides, {
    linked: round,
    detail: { ...sideCount, first: 4 },
    measureEdgeLimit: ({ size: [across, , tall], detail }) =>
      measureInradius(2 * measurePrismApothem(detail, across), tall),
  }),
  cone: createKind('Cone', [radius, height], {
    detail: {
      label: 'Top',
      name: 'Top radius',
      field: 'topRadius',
      share: 0.5,
      unit: 'mm',
      first: 0,
    },
    measureEdgeLimit: measureConeLimit,
  }),
  prism: createKind('Prism', sides, {
    linked: round,
    detail: { ...sideCount, first: 6 },
    measureEdgeLimit: ({ size: [across, , tall], detail }) =>
      Math.min(measurePrismApothem(detail, across), tall / 2),
  }),
  tube: createKind('Tube', [radius, height], {
    detail: {
      label: 'T',
      name: 'Wall',
      field: 'wall',
      share: 1,
      unit: 'mm',
      first: 2,
    },
    measureEdgeLimit: ({ size: [, , tall], detail }) =>
      Math.min(detail, tall) / 2,
  }),
  torus: createKind('Torus', [radius, height], { size: [20, 20, 6] }),
  capsule: createKind('Capsule', [radius, height], { size: [10, 10, 20] }),
  slot: createKind('Slot', sides, {
    size: [20, 10, 10],
    measureEdgeLimit: ({ size }) => Math.min(...size) / 2,
  }),
  fillet: createKind('Fillet', sides),
}

/** The sides set together with `axis`. */
export const findLinked = (primitive: Primitive, axis: Axis) =>
  shapeKinds[primitive].linked.find(axes => axes.includes(axis)) ?? [axis]

export const isPrimitive = (value: unknown): value is Primitive =>
  typeof value === 'string' && Object.hasOwn(shapeKinds, value)
