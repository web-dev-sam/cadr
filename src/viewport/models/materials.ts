import { MeshStandardMaterial } from 'three'

import type { Role } from '../../document/types'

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

const createMaterial = (role: Role, look: Look) => {
  const [factor, units] = depthNudges[look]
  const isHole = role === 'hole'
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

const createLooks = (role: Role): Record<Look, MeshStandardMaterial> => ({
  plain: createMaterial(role, 'plain'),
  selected: createMaterial(role, 'selected'),
  hovered: createMaterial(role, 'hovered'),
})

export const createMaterials = () => {
  const byRole: Record<Role, Record<Look, MeshStandardMaterial>> = {
    solid: createLooks('solid'),
    hole: createLooks('hole'),
  }
  return {
    find: (role: Role, look: Look) => byRole[role][look],
    dispose: () => {
      for (const materials of Object.values(byRole)) {
        for (const material of Object.values(materials)) material.dispose()
      }
    },
  }
}
