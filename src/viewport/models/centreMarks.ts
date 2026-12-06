import {
  BufferGeometry,
  CanvasTexture,
  Group,
  Line,
  LineDashedMaterial,
  Points,
  PointsMaterial,
  Vector2,
  Vector3,
} from 'three'
import type { Object3D } from 'three'

import type { ShapeLayer } from '../../document/types'

const cornerSteps = 12
const dotPixels = 5
const dotTextureSize = 64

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

/** Dashes measured in shares of a shape's largest side, so one material serves every shape and never recompiles. */
export const createLoopMaterial = () =>
  new LineDashedMaterial({
    color: 0x1e293b,
    dashSize: 0.04,
    gapSize: 0.03,
    transparent: true,
    opacity: 0.8,
  })

/**
 * Dashed loops round the middle of a shape, one across each of its own axes, in its own frame. Each
 * sits a hair outside the surface so it draws on it rather than flickering into it.
 */
export const createCentreMarks = (
  shape: ShapeLayer,
  material: LineDashedMaterial,
) => {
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
  const loops = new Group()
  const toShare = 1 / largest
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
    const distances = loop.geometry.getAttribute('lineDistance')
    for (let i = 0; i < distances.count; i++)
      distances.setX(i, distances.getX(i) * toShare)
    loops.add(loop)
  }
  return loops
}

/** A red dot for a shape's anchor, drawn over everything and the same size at any zoom. */
export const createAnchorDot = () => {
  const canvas = document.createElement('canvas')
  canvas.width = dotTextureSize
  canvas.height = dotTextureSize
  const context = canvas.getContext('2d')
  const middle = dotTextureSize / 2
  if (context !== null) {
    context.fillStyle = '#fff'
    context.beginPath()
    context.arc(middle, middle, middle - 2, 0, 2 * Math.PI)
    context.fill()
  }
  const dot = new Points(
    new BufferGeometry().setFromPoints([new Vector3()]),
    new PointsMaterial({
      color: 0xef4444,
      size: dotPixels * window.devicePixelRatio,
      sizeAttenuation: false,
      map: new CanvasTexture(canvas),
      alphaTest: 0.5,
      depthTest: false,
    }),
  )
  dot.renderOrder = 2
  dot.visible = false
  return dot
}

export const disposeMarks = (object: Object3D) => {
  object.traverse(child => {
    if (child instanceof Line) {
      child.geometry.dispose()
    } else if (child instanceof Points) {
      child.geometry.dispose()
      if (child.material instanceof PointsMaterial) {
        child.material.map?.dispose()
        child.material.dispose()
      }
    }
  })
}
