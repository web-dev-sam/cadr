import { applyCommand } from './commands'
import type { Command } from './commands'
import type { Doc } from './types'

const empty: Doc = { nodes: {}, root: [], variables: [] }
const commands: Command[] = [
  { type: 'add', payload: { id: 'cube', primitive: 'box', anchor: [0, 0, 0] } },
  { type: 'rename', payload: { id: 'cube', name: 'Cube' } },
]

export const createStartDocument = (): Doc =>
  commands.reduce(applyCommand, empty)
