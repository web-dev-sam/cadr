import type { Doc } from '../document/types'
import { createRaspberryPi4Case } from './raspberryPi4Case'

export type Template = { name: string; create: () => Doc }

export const templates: Template[] = [
  { name: 'Raspberry Pi 4 case bottom', create: createRaspberryPi4Case },
]
