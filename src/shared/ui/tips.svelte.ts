import type { Attachment } from 'svelte/attachments'
import { SvelteMap } from 'svelte/reactivity'

export interface Tip {
  /** Keep it short; it repeats what the control does. */
  label: string
  /** A quieter second half. */
  detail?: string
  /** Keyboard shortcut shown after the label. */
  shortcut?: string | undefined
}

/** What every control with a tooltip says. Tooltip.svelte shows it. */
export const tips = new SvelteMap<Element, () => Tip | null>()

/**
 * Gives a control a tooltip; null turns it off.
 *
 * Controls inside one `data-tip-group` share a popup that slides between them.
 * The attribute's value, `top` or `bottom`, is the side it opens on.
 */
export function tip(content: () => Tip | null): Attachment {
  return (node) => {
    tips.set(node, content)
    return () => tips.delete(node)
  }
}
