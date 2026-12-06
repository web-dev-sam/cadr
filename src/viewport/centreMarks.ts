import {
  BufferGeometry,
  Group,
  Line,
  LineDashedMaterial,
  Vector2,
  Vector3,
} from 'three'
import type { Object3D } from 'three'

import type { ShapeLayer } from '../document/types'

const cornerSteps = 12

/** A rectangle with rounded corners, closed; a circle when the radius is half of both sides. */
const listSectionPoints = (halfA: number, halfB: number, radius: number) => {
  const corner = Math.min(radius, halfA, halfB)
  const centres: [number, number][] = [
    [halfA - corner, halfB - corner],
    [corner - halfA, halfB - corner],
    [corner - halfA, corner - halfB],
    [halfA - corner, corner - halfB],
  ]
  const points = centres.flatMap(([x, y], quarter) =>
    [...Array(cornerSteps + 1).keys()].map(step => {
      const angle = ((quarter + step / cornerSteps) * Math.PI) / 2
      return new Vector2(
        x + corner * Math.cos(angle),
        y + corner * Math.sin(angle),
      )
    }),
  )
  return [...points, ...points.slice(0, 1)]
}

/**
 * Dashed loops round the middle of a shape, one across each of its own axes, in its own frame. Each
 * sits a hair outside the surface so it draws on it rather than flickering into it.
 */
export const createCentreMarks = (shape: ShapeLayer) => {
  const [width, depth, height] = shape.size
  const largest = Math.max(width, depth, height)
  const lift = largest * 0.004 + 0.02
  const isSphere = shape.primitive === 'sphere'
  const sideRadius = isSphere ? width / 2 : shape.edgeRadius
  const baseRadius = shape.primitive === 'box' ? shape.edgeRadius : width / 2
  const sections = [
    {
      halves: [depth / 2, height / 2],
      radius: sideRadius,
      place: ({ x, y }: Vector2) => new Vector3(0, x, y),
    },
    {
      halves: [width / 2, height / 2],
      radius: sideRadius,
      place: ({ x, y }: Vector2) => new Vector3(x, 0, y),
    },
    {
      halves: [width / 2, depth / 2],
      radius: baseRadius,
      place: ({ x, y }: Vector2) => new Vector3(x, y, 0),
    },
  ]
  const material = new LineDashedMaterial({
    color: 0x1e293b,
    dashSize: largest * 0.04,
    gapSize: largest * 0.03,
    transparent: true,
    opacity: 0.8,
  })
  const loops = new Group()
  for (const {
    halves: [halfA = 0, halfB = 0],
    radius,
    place,
  } of sections) {
    const outline = listSectionPoints(halfA + lift, halfB + lift, radius + lift)
    const loop = new Line(
      new BufferGeometry().setFromPoints(outline.map(place)),
      material,
    )
    loop.computeLineDistances()
    loops.add(loop)
  }
  return loops
}

export const disposeLines = (object: Object3D) => {
  object.traverse(child => {
    if (!(child instanceof Line)) return
    child.geometry.dispose()
    if (child.material instanceof LineDashedMaterial) child.material.dispose()
  })
}
