const KEYS = new Set([
  'Tab',
  'Enter',
  ' ',
  'Escape',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
])

/**
 * Keeps on the page whether it is being used by keyboard or by pointer: what
 * the keyboard sets off is instant. Captured, so that it is known before
 * anything answers the key or the press. Unset until then, and a click without
 * either, from a screen reader, leaves it.
 */
export function trackInputMode() {
  const { dataset } = document.documentElement
  addEventListener(
    'keydown',
    ({ key }) => {
      if (KEYS.has(key)) dataset.input = 'keys'
    },
    { capture: true },
  )
  addEventListener('pointerdown', () => (dataset.input = 'mouse'), {
    capture: true,
  })
}

export function inputMode() {
  return document.documentElement.dataset.input
}
