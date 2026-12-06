import { onKeyStroke } from '@vueuse/core'

type NavigationActions = {
  focusAll: () => void
  orbitBy: (azimuth: number, polar: number) => void
  zoomBy: (factor: number) => void
}

const turn = Math.PI / 12
const zoomStep = 1.25

export const useNavigationKeys = ({
  focusAll,
  orbitBy,
  zoomBy,
}: NavigationActions) => {
  const keyActions: Record<string, () => void> = {
    ArrowLeft: () => orbitBy(turn, 0),
    ArrowRight: () => orbitBy(-turn, 0),
    ArrowUp: () => orbitBy(0, turn),
    ArrowDown: () => orbitBy(0, -turn),
    '+': () => zoomBy(1 / zoomStep),
    '=': () => zoomBy(1 / zoomStep),
    '-': () => zoomBy(zoomStep),
    Escape: focusAll,
  }

  // Ctrl and Cmd with + and - stay the browser's page zoom.
  onKeyStroke(event => {
    if (event.ctrlKey || event.metaKey || event.altKey) return
    const isFitAll = event.code === 'Digit1' && event.shiftKey
    const action = isFitAll ? focusAll : keyActions[event.key]
    if (action === undefined) return
    event.preventDefault()
    action()
  })
}
