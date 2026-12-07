import { MeshStandardMaterial } from 'three'

export type Look = 'plain' | 'selected' | 'hovered' | 'offBed'

const colours: Record<Look, number> = {
  plain: 0x8aa4c8,
  selected: 0x5b8de0,
  hovered: 0x8fb3f0,
  offBed: 0xe5484d,
}
const plainToolColour = 0xc4cad4
// A flush highlighted face wins by a nudge smaller than the centre loops' lift; selected beats hovered.
const depthNudges: Record<Look, [number, number]> = {
  plain: [0, 0],
  selected: [-1, -4],
  hovered: [-0.5, -2],
  offBed: [0, 0],
}
const toolOpacities: Record<Look, number> = {
  plain: 0.25,
  selected: 0.45,
  hovered: 0.35,
  offBed: 0.25,
}

const createMaterial = (isTool: boolean, look: Look) => {
  const [factor, units] = depthNudges[look]
  return new MeshStandardMaterial({
    color: isTool && look === 'plain' ? plainToolColour : colours[look],
    roughness: 0.6,
    polygonOffset: look === 'selected' || look === 'hovered',
    polygonOffsetFactor: factor,
    polygonOffsetUnits: units,
    // A hole or intersect is a faint see-through copy: the cut shows through it, and it hides nothing behind it.
    transparent: isTool,
    opacity: isTool ? toolOpacities[look] : 1,
    depthWrite: !isTool,
  })
}

const createLooks = (isTool: boolean): Record<Look, MeshStandardMaterial> => ({
  plain: createMaterial(isTool, 'plain'),
  selected: createMaterial(isTool, 'selected'),
  hovered: createMaterial(isTool, 'hovered'),
  offBed: createMaterial(isTool, 'offBed'),
})

export const createMaterials = () => {
  const solid = createLooks(false)
  const tool = createLooks(true)
  return {
    find: (isTool: boolean, look: Look) => (isTool ? tool : solid)[look],
    dispose: () => {
      for (const material of [solid, tool].flatMap(Object.values))
        material.dispose()
    },
  }
}
