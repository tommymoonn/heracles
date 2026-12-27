import { quintOut } from 'svelte/easing'
import type { AnimationConfig } from 'svelte/animate'
import type { TransitionConfig } from 'svelte/transition'
import { inputMode } from '../../shared/lib/inputMode'
import { prefersReducedMotion } from '../../shared/lib/motion'

/*
 * A session added to or removed from a list that is on screen. The rest of the
 * list glides to its place; `quintOut` is --ease-out, for Svelte.
 */

type Transition = (row: Element) => TransitionConfig

const unlessStill = (duration: number) =>
  prefersReducedMotion() || inputMode() === 'keys' ? 0 : duration

/** Svelte's own `flip` also scales what changes size: a month, with its text. */
export function glide(
  _node: Element,
  { from, to }: { from: DOMRect; to: DOMRect },
): AnimationConfig {
  const y = from.top - to.top
  return {
    duration: unlessStill(260),
    easing: quintOut,
    css: (_t, u) => `transform: translateY(${y * u}px)`,
  }
}

export const appear: Transition = () => ({
  duration: unlessStill(260),
  easing: quintOut,
  css: (t: number, u: number) =>
    `opacity: ${t}; transform: translateY(${-6 * u}px)`,
})

/** Only opacity: Svelte holds the row where it was with a transform. */
export const vanish: Transition = () => ({
  duration: unlessStill(160),
  easing: quintOut,
  css: (t: number) => `opacity: ${t}`,
})
