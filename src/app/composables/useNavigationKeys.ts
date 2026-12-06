import { useShortcut } from './useShortcut'

type NavigationActions = {
  focusAll: () => void
  frameSelection: () => void
  orbitBy: (azimuth: number, polar: number) => void
  zoomBy: (factor: number) => void
}

const turn = Math.PI / 12
const zoomStep = 1.25

export const useNavigationKeys = ({
  focusAll,
  frameSelection,
  orbitBy,
  zoomBy,
}: NavigationActions) => {
  const keyActions: Record<string, () => void> = {
    ArrowLeft: () => orbitBy(-turn, 0),
    ArrowRight: () => orbitBy(turn, 0),
    ArrowUp: () => orbitBy(0, -turn),
    ArrowDown: () => orbitBy(0, turn),
    '+': () => zoomBy(1 / zoomStep),
    '=': () => zoomBy(1 / zoomStep),
    '-': () => zoomBy(zoomStep),
  }
  const framing: Record<string, () => void> = {
    Digit1: focusAll,
    Digit2: frameSelection,
  }

  // Ctrl and Cmd with + and - stay the browser's page zoom.
  useShortcut(event => {
    if (event.ctrlKey || event.metaKey || event.altKey) return false
    const action = event.shiftKey ? framing[event.code] : keyActions[event.key]
    action?.()
    return action !== undefined
  })
}
