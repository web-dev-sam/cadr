import { onKeyStroke } from '@vueuse/core'

const isTypingIn = (target: EventTarget | null) =>
  target instanceof HTMLInputElement ||
  target instanceof HTMLTextAreaElement ||
  (target instanceof HTMLElement && target.isContentEditable)

export const useShortcut = (onKey: (event: KeyboardEvent) => boolean) => {
  onKeyStroke(event => {
    if (isTypingIn(event.target)) return
    if (onKey(event)) event.preventDefault()
  })
}
