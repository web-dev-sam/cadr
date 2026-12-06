import type { Object3D } from 'three'

type InspectionSetup = {
  canvas: HTMLCanvasElement
  pick: (x: number, y: number) => Object3D | undefined
  onInspect: (picked: Object3D | undefined, x: number, y: number) => void
}

/** Holding Alt inspects the shape under the cursor; releasing Alt or leaving the canvas ends it. */
export const startInspection = ({
  canvas,
  pick,
  onInspect,
}: InspectionSetup) => {
  let pointer: { x: number; y: number } | undefined
  let isAltHeld = false
  let isInspecting = false

  const showInspected = () => {
    const picked =
      isAltHeld && pointer !== undefined
        ? pick(pointer.x, pointer.y)
        : undefined
    if (picked === undefined && !isInspecting) return
    isInspecting = picked !== undefined
    onInspect(picked, pointer?.x ?? 0, pointer?.y ?? 0)
  }

  const followPointer = (event: PointerEvent) => {
    const bounds = canvas.getBoundingClientRect()
    pointer = { x: event.clientX - bounds.left, y: event.clientY - bounds.top }
    isAltHeld = event.altKey
    showInspected()
  }

  const forgetPointer = () => {
    pointer = undefined
    showInspected()
  }

  // Releasing Alt alone would otherwise focus the browser's menu bar on some systems.
  const followAlt = (event: KeyboardEvent) => {
    if (event.key !== 'Alt') return
    if (event.type === 'keyup') event.preventDefault()
    isAltHeld = event.type === 'keydown'
    showInspected()
  }

  const releaseAlt = () => {
    isAltHeld = false
    showInspected()
  }

  canvas.addEventListener('pointermove', followPointer)
  canvas.addEventListener('pointerleave', forgetPointer)
  window.addEventListener('keydown', followAlt)
  window.addEventListener('keyup', followAlt)
  window.addEventListener('blur', releaseAlt)

  return {
    stop: () => {
      canvas.removeEventListener('pointermove', followPointer)
      canvas.removeEventListener('pointerleave', forgetPointer)
      window.removeEventListener('keydown', followAlt)
      window.removeEventListener('keyup', followAlt)
      window.removeEventListener('blur', releaseAlt)
    },
  }
}
