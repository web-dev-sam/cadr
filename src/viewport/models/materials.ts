import { MeshStandardMaterial } from 'three'

export type Look = 'plain' | 'selected' | 'hovered'

const colours: Record<Look, number> = {
  plain: 0x8aa4c8,
  selected: 0x5b8de0,
  hovered: 0x8fb3f0,
}
const plainHoleColour = 0xc4cad4
// A flush highlighted face wins by a nudge smaller than the centre loops' lift; selected beats hovered.
const depthNudges: Record<Look, [number, number]> = {
  plain: [0, 0],
  selected: [-1, -4],
  hovered: [-0.5, -2],
}
const holeOpacities: Record<Look, number> = {
  plain: 0.25,
  selected: 0.45,
  hovered: 0.35,
}

const createMaterial = (isHole: boolean, look: Look) => {
  const [factor, units] = depthNudges[look]
  return new MeshStandardMaterial({
    color: isHole && look === 'plain' ? plainHoleColour : colours[look],
    roughness: 0.6,
    polygonOffset: look !== 'plain',
    polygonOffsetFactor: factor,
    polygonOffsetUnits: units,
    // A hole is a faint see-through copy: the cut shows through it, and it hides nothing behind it.
    transparent: isHole,
    opacity: isHole ? holeOpacities[look] : 1,
    depthWrite: !isHole,
  })
}

const createLooks = (isHole: boolean): Record<Look, MeshStandardMaterial> => ({
  plain: createMaterial(isHole, 'plain'),
  selected: createMaterial(isHole, 'selected'),
  hovered: createMaterial(isHole, 'hovered'),
})

export const createMaterials = () => {
  const solid = createLooks(false)
  const hole = createLooks(true)
  return {
    find: (isHole: boolean, look: Look) => (isHole ? hole : solid)[look],
    dispose: () => {
      for (const material of [solid, hole].flatMap(Object.values))
        material.dispose()
    },
  }
}
