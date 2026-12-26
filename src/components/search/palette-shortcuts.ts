export type PaletteShortcutAction = 'toggle' | 'focus-search'

export interface PaletteShortcutEvent {
  key: string
  metaKey?: boolean
  ctrlKey?: boolean
  altKey?: boolean
  shiftKey?: boolean
  isComposing?: boolean
  defaultPrevented?: boolean
}

export interface PaletteShortcutContext {
  editable: boolean
  paletteOpen: boolean
  otherDialogOpen: boolean
  hasVisibleSearchInput: boolean
}

export function resolvePaletteShortcut(
  event: PaletteShortcutEvent,
  context: PaletteShortcutContext
): PaletteShortcutAction | null {
  if (event.defaultPrevented || event.isComposing || event.altKey) return null
  const key = event.key.toLowerCase()
  if ((event.metaKey || event.ctrlKey) && !event.shiftKey && key === 'k') {
    if (context.editable && !context.paletteOpen) return null
    if (context.otherDialogOpen) return null
    return 'toggle'
  }
  if (key !== '/' || event.metaKey || event.ctrlKey || event.shiftKey) return null
  if (context.editable || context.paletteOpen || context.otherDialogOpen) return null
  return context.hasVisibleSearchInput ? 'focus-search' : 'toggle'
}
