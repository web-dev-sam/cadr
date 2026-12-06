import { applyCommand } from './commands'
import type { Command } from './commands'
import type { Doc } from './types'

export type History = {
  past: readonly Doc[]
  present: Doc
  future: readonly Doc[]
}

const depth = 200

export const startHistory = (present: Doc): History => ({
  past: [],
  present,
  future: [],
})

/** A command that changes nothing stays out of the history, so an undo always undoes something. */
export const runCommand = (history: History, command: Command): History => {
  const present = applyCommand(history.present, command)
  if (JSON.stringify(present) === JSON.stringify(history.present))
    return history
  return {
    past: [...history.past, history.present].slice(-depth),
    present,
    future: [],
  }
}

export const undoCommand = (history: History): History => {
  const previous = history.past.at(-1)
  if (previous === undefined) return history
  return {
    past: history.past.slice(0, -1),
    present: previous,
    future: [history.present, ...history.future],
  }
}

export const redoCommand = (history: History): History => {
  const [next, ...future] = history.future
  if (next === undefined) return history
  return { past: [...history.past, history.present], present: next, future }
}
