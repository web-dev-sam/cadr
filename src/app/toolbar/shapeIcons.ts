import type { Component } from 'vue'
import Dome from '~icons/cadr/dome'
import Fillet from '~icons/cadr/fillet'
import Slot from '~icons/cadr/slot'
import Box from '~icons/lucide/box'
import Circle from '~icons/lucide/circle'
import Cone from '~icons/lucide/cone'
import Cylinder from '~icons/lucide/cylinder'
import Disc from '~icons/lucide/disc'
import Egg from '~icons/lucide/egg'
import Hexagon from '~icons/lucide/hexagon'
import Pill from '~icons/lucide/pill'
import Pyramid from '~icons/lucide/pyramid'
import Torus from '~icons/lucide/torus'
import TriangleRight from '~icons/lucide/triangle-right'

import type { Primitive } from '../../document/types'

export const shapeIcons: Record<Primitive, Component> = {
  box: Box,
  cylinder: Cylinder,
  sphere: Circle,
  ellipsoid: Egg,
  dome: Dome,
  wedge: TriangleRight,
  pyramid: Pyramid,
  cone: Cone,
  prism: Hexagon,
  tube: Disc,
  torus: Torus,
  capsule: Pill,
  slot: Slot,
  fillet: Fillet,
}
