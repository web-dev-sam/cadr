import type { Axis, ShapeLayer } from '../types'
import { measurePrism } from './corners'
import { shapeKinds } from './kinds'

const smallestSize = 0.1
const fewestSides = 3
const mostSides = 24
const gap = 0.01

// Edits add up float error; a micron is far below what a printer resolves.
export const roundToMicron = (value: number) => Math.round(value * 1000) / 1000

const fitDetail = (shape: ShapeLayer) => {
  const [width] = shape.size
  if (shape.primitive === 'prism' || shape.primitive === 'pyramid')
    return Math.round(Math.min(Math.max(shape.detail, fewestSides), mostSides))
  if (shape.primitive === 'cone') return Math.max(0, shape.detail)
  if (shape.primitive === 'tube')
    return Math.min(Math.max(shape.detail, smallestSize), width / 2 - gap)
  return 0
}

export const fitShape = (shape: ShapeLayer, changedAxis: Axis = 0) => {
  shape.detail = roundToMicron(fitDetail(shape))
  const { size, primitive } = shape
  const [width, depth, height] = size
  if (primitive === 'prism' || primitive === 'pyramid') {
    const { widthShare, depthShare } = measurePrism(shape.detail)
    if (changedAxis === 1)
      size[0] = roundToMicron((depth * widthShare) / depthShare)
    else size[1] = roundToMicron((width * depthShare) / widthShare)
  }
  if (primitive === 'torus')
    size[2] = roundToMicron(Math.min(height, width / 2 - gap))
  if (primitive === 'capsule') size[2] = Math.max(height, width)
  const limit = shapeKinds[primitive].measureEdgeLimit?.(shape) ?? 0
  shape.edgeRadius = roundToMicron(
    Math.max(0, Math.min(shape.edgeRadius, limit - gap)),
  )
}
