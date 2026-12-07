import { computed, readonly, shallowRef, toValue, watch } from 'vue'
import type { MaybeRefOrGetter } from 'vue'

import { copyLayers, renewIds } from '../../document/commands'
import type { Command, DropPlace } from '../../document/commands'
import { findParent, listInTreeOrder } from '../../document/tree'
import type { Doc, Id } from '../../document/types'
import { useShortcut } from './useShortcut'

/** Copied layers, and the layers that came from them: the originals and every paste so far. */
type Clipboard = { clip: Doc; sources: readonly Id[] }

type LayerOptions = {
  doc: MaybeRefOrGetter<Doc>
  /** View mode only looks: selecting and hiding work, changing the tree does not. */
  canEdit: MaybeRefOrGetter<boolean>
  run: (command: Command) => void
  undo: () => void
  redo: () => void
}

/** The selected layers and the layer commands, from the layers panel and the keyboard. */
export const useLayers = ({ doc, canEdit, run, undo, redo }: LayerOptions) => {
  const selection = shallowRef<Id[]>([])
  const clipboard = shallowRef<Clipboard>()

  watch(
    () => toValue(doc),
    current => {
      const kept = selection.value.filter(id => id in current.nodes)
      if (kept.length !== selection.value.length) selection.value = kept
    },
  )

  /** Shift adds or removes a layer; a plain click selects only it; undefined clears. */
  function selectLayer(id: Id | undefined, isAdding = false) {
    if (id === undefined) selection.value = []
    else if (!isAdding) selection.value = [id]
    else if (selection.value.includes(id))
      selection.value = selection.value.filter(selected => selected !== id)
    else selection.value = [...selection.value, id]
  }

  function runEdit(command: Command) {
    if (toValue(canEdit)) run(command)
  }

  function groupSelection() {
    if (selection.value.length === 0 || !toValue(canEdit)) return
    const groupId = crypto.randomUUID()
    run({ type: 'group', payload: { ids: selection.value, groupId } })
    if (groupId in toValue(doc).nodes) selection.value = [groupId]
  }

  function ungroupSelection() {
    if (!toValue(canEdit)) return
    const { nodes } = toValue(doc)
    const released = selection.value.flatMap(id => {
      const layer = nodes[id]
      return layer?.kind === 'group' ? layer.children : [id]
    })
    run({ type: 'ungroup', payload: { ids: selection.value } })
    selection.value = released
  }

  function deleteSelection() {
    runEdit({ type: 'delete', payload: { ids: selection.value } })
  }

  function copySelection() {
    if (selection.value.length === 0) return
    const clip = copyLayers(toValue(doc), selection.value)
    clipboard.value = { clip, sources: clip.root }
  }

  // Pastes at the end of the selected group, else of the selected layer's group. A group the
  // clipboard came from counts as a layer: copying a group and pasting at once puts the copy beside it.
  function pasteClipboard() {
    if (clipboard.value === undefined || !toValue(canEdit)) return
    const { clip, sources } = clipboard.value
    const current = toValue(doc)
    const target = listInTreeOrder(current).find(id =>
      selection.value.includes(id),
    )
    const isIntoGroup =
      target !== undefined &&
      current.nodes[target]?.kind === 'group' &&
      !sources.includes(target)
    const parent =
      target === undefined || isIntoGroup ? target : findParent(current, target)
    const pasted = renewIds(clip, () => crypto.randomUUID())
    run({ type: 'paste', payload: { clip: pasted, parent } })
    const added = pasted.root.filter(id => id in toValue(doc).nodes)
    if (added.length === 0) return
    clipboard.value = { clip, sources: [...sources, ...added] }
    selection.value = added
  }

  useShortcut(event => {
    const isCommand = event.metaKey || event.ctrlKey
    const key = event.key.toLowerCase()
    if (isCommand && key === 'z') {
      if (event.shiftKey) redo()
      else undo()
      return true
    }
    if (isCommand && key === 'y') {
      redo()
      return true
    }
    if (isCommand && key === 'c' && selection.value.length > 0) {
      copySelection()
      return true
    }
    if (!toValue(canEdit)) return false
    if (isCommand && key === 'g') {
      if (event.shiftKey) ungroupSelection()
      else groupSelection()
      return true
    }
    if (isCommand && key === 'v') {
      pasteClipboard()
      return true
    }
    if (!isCommand && (key === 'delete' || key === 'backspace')) {
      deleteSelection()
      return true
    }
    return false
  })

  return {
    selection: readonly(selection),
    hasClipboard: computed(() => clipboard.value !== undefined),
    selectLayer,
    groupSelection,
    ungroupSelection,
    copySelection,
    pasteClipboard,
    deleteSelection,
    renameLayer: (id: Id, name: string) => {
      runEdit({ type: 'rename', payload: { id, name } })
    },
    setHidden: (id: Id, hidden: boolean) => {
      run({ type: 'setHidden', payload: { id, hidden } })
    },
    reorderLayers: (ids: Id[], target: Id, place: DropPlace) => {
      runEdit({ type: 'reorder', payload: { ids, target, place } })
    },
  }
}
