import { expose, transfer } from 'comlink'
import {
  isShape3D,
  makeBaseBox,
  makeCompound,
  makeCylinder,
  makeSphere,
  setOC,
} from 'replicad'
import type { Shape3D } from 'replicad'
import initOpenCascade from 'replicad-opencascadejs'
import wasmUrl from 'replicad-opencascadejs/wasm?url'

import type { Axis, Vec3 } from '../document/types'
import type {
  KernelApi,
  MeshBuffers,
  MeshRequest,
  ShapeGeometry,
  Tool,
} from './api'

type MeshQuality = { tolerance: number; angularTolerance: number }

// Holes and clips grow this much every way, so a face flush with a solid's leaves no paper-thin skin.
const overshoot = 0.01
// Screen meshes stay within 0.1% of a shape's size of its surface, not a fixed distance: a large
// sphere at 0.02 mm takes hundreds of milliseconds to mesh and looks no rounder.
const screenTolerance = { least: 0.02, share: 0.001 }
const printQuality: MeshQuality = { tolerance: 0.01, angularTolerance: 5 }
const worldAxes: [Vec3, Vec3, Vec3] = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
]

const loading = initOpenCascade({ locateFile: () => wasmUrl }).then(setOC)

const convertShape = (shape: Shape3D, quality: MeshQuality): MeshBuffers => {
  const mesh = shape.mesh(quality)
  shape.delete()
  return {
    vertices: new Float32Array(mesh.vertices),
    normals: new Float32Array(mesh.normals),
    triangles: new Uint32Array(mesh.triangles),
  }
}

const createEmptyMesh = (): MeshBuffers => ({
  vertices: new Float32Array(),
  normals: new Float32Array(),
  triangles: new Uint32Array(),
})

const buildSolid = ({ primitive, size: [x, y, z] }: ShapeGeometry): Shape3D => {
  if (primitive === 'sphere') return makeSphere(x / 2)
  if (primitive === 'cylinder') return makeCylinder(x / 2, z, [0, 0, -z / 2])
  return makeBaseBox(x, y, z).translate([0, 0, -z / 2])
}

// The document caps the radius, but a fillet OpenCascade still refuses leaves the edges sharp
// rather than losing the shape.
const roundEdges = (solid: Shape3D, radius: number): Shape3D => {
  if (radius <= 0) return solid
  try {
    const rounded = solid.fillet(radius)
    solid.delete()
    return rounded
  } catch {
    return solid
  }
}

const buildShape = (geometry: ShapeGeometry) =>
  roundEdges(buildSolid(geometry), geometry.edgeRadius)

const turnShape = (
  shape: Shape3D,
  rotation: Vec3,
  order: Axis[],
  sign: number,
) =>
  order.reduce((turned, axis) => {
    const angle = rotation[axis] * sign
    return angle === 0
      ? turned
      : turned.rotate(angle, [0, 0, 0], worldAxes[axis])
  }, shape)

// Three.js turns about X, then Y, then Z of the shape itself: about the world's Z, Y, X in that order.
const placeTool = (
  { geometry, rotation, offset }: Tool,
  solidRotation: Vec3,
) => {
  const [width, depth, height] = geometry.size
  const grown: Vec3 = [
    width + 2 * overshoot,
    depth + 2 * overshoot,
    height + 2 * overshoot,
  ]
  const tool = turnShape(
    buildShape({ ...geometry, size: grown }),
    rotation,
    [2, 1, 0],
    1,
  )
  return turnShape(tool.translate(offset), solidRotation, [0, 1, 2], -1)
}

/** `change(shape, tool)`, freeing both; a step OpenCascade refuses leaves the shape as it was. */
const applyTool = (
  shape: Shape3D,
  tool: Shape3D,
  change: (shape: Shape3D, tool: Shape3D) => Shape3D,
) => {
  try {
    const result = change(shape, tool)
    shape.delete()
    return result
  } catch {
    return shape
  } finally {
    tool.delete()
  }
}

const joinShapes = (merged: Shape3D, shape: Shape3D): Shape3D => {
  try {
    return merged.fuse(shape)
  } catch {
    const compound = makeCompound([merged, shape])
    return isShape3D(compound) ? compound : merged.clone()
  }
}

// Shapes OpenCascade cannot fuse are kept side by side, so nothing is lost from a clip or a print.
const mergeShapes = ([first, ...rest]: Shape3D[]) =>
  first === undefined
    ? undefined
    : rest.reduce((merged, shape) => {
        const joined = joinShapes(merged, shape)
        merged.delete()
        shape.delete()
        return joined
      }, first)

/** The solid minus its holes and trimmed to its clips; undefined when a clip leaves nothing of it. */
const buildPart = ({ geometry, rotation, holes, clips }: MeshRequest) => {
  if (clips.some(level => level.length === 0)) return undefined
  const cut = holes.reduce(
    (solid, hole) =>
      applyTool(solid, placeTool(hole, rotation), (shape, tool) =>
        shape.cut(tool),
      ),
    buildShape(geometry),
  )
  return clips.reduce((solid, level) => {
    const region = mergeShapes(level.map(clip => placeTool(clip, rotation)))
    return region === undefined
      ? solid
      : applyTool(solid, region, (shape, tool) => shape.intersect(tool))
  }, cut)
}

const sendMeshes = (meshes: MeshBuffers[]) =>
  transfer(
    meshes,
    meshes.flatMap(mesh => [
      mesh.vertices.buffer,
      mesh.normals.buffer,
      mesh.triangles.buffer,
    ]),
  )

const measureScreenQuality = ({ size }: ShapeGeometry): MeshQuality => ({
  tolerance: Math.max(
    screenTolerance.least,
    Math.max(...size) * screenTolerance.share,
  ),
  angularTolerance: 10,
})

const api: KernelApi = {
  load: () => loading,
  buildShapes: requests =>
    sendMeshes(
      requests.map(request => {
        const part = buildPart(request)
        return part === undefined
          ? createEmptyMesh()
          : convertShape(part, measureScreenQuality(request.geometry))
      }),
    ),
  buildPrint: objects =>
    sendMeshes(
      objects.map(parts => {
        const placed = parts.flatMap(({ request, rotation, centre }) => {
          const part = buildPart(request)
          if (part === undefined) return []
          return [turnShape(part, rotation, [2, 1, 0], 1).translate(centre)]
        })
        const merged = mergeShapes(placed)
        return merged === undefined
          ? createEmptyMesh()
          : convertShape(merged, printQuality)
      }),
    ),
}

expose(api)
