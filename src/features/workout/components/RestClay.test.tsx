import { render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { RestClay } from './RestClay'

function clay(container: HTMLElement) {
  const element = container.querySelector<HTMLElement>('[data-rest-clay]')
  if (!element) throw new Error('Missing clay layer')
  return element
}

function lift(container: HTMLElement) {
  const element = container.querySelector<HTMLElement>('[data-rest-clay-lift]')
  if (!element) throw new Error('Missing lift layer')
  return element
}

describe('RestClay', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('covers the share of the page that rest has left', () => {
    const { container, rerender } = render(
      <RestClay remainingMs={90_000} running targetMs={90_000} />,
    )
    expect(clay(container).style.transform).toBe('translateY(0.000%)')
    expect(clay(container)).toHaveAttribute('data-showing')

    rerender(<RestClay remainingMs={22_500} running targetMs={90_000} />)
    expect(clay(container).style.transform).toBe('translateY(75.000%)')
    expect(lift(container).style.transform).toBe('translateY(75.000%)')
  })

  it.each([
    ['no rest', 0, 0],
    ['rest that is over', -5_000, 90_000],
  ])('leaves the page clear for %s', (_label, remainingMs, targetMs) => {
    const { container } = render(
      <RestClay
        remainingMs={remainingMs}
        running={false}
        targetMs={targetMs}
      />,
    )
    expect(clay(container).style.transform).toBe('translateY(100.000%)')
    expect(clay(container)).not.toHaveAttribute('data-showing')
  })

  it('plays one animation per rest instead of one per display tick', () => {
    const moves: Record<'clay' | 'lift', unknown[]> = { clay: [], lift: [] }
    function animate(this: HTMLElement, ...move: unknown[]) {
      moves[this.hasAttribute('data-rest-clay') ? 'clay' : 'lift'].push(move)
      return {
        playState: 'running',
        currentTime: 0,
        cancel: vi.fn(),
        finished: new Promise(() => undefined),
      } as unknown as Animation
    }
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(800)
    const original = Object.getOwnPropertyDescriptor(
      HTMLElement.prototype,
      'animate',
    )
    Object.defineProperty(HTMLElement.prototype, 'animate', {
      configurable: true,
      value: animate,
    })

    try {
      const { rerender } = render(
        <RestClay remainingMs={90_000} running targetMs={90_000} />,
      )
      rerender(<RestClay remainingMs={89_000} running targetMs={90_000} />)
      expect(moves.clay).toHaveLength(1)

      // Ten more seconds is a new course, and so is a clock that has drifted.
      rerender(<RestClay remainingMs={99_000} running targetMs={100_000} />)
      expect(moves.clay).toHaveLength(2)
      rerender(<RestClay remainingMs={60_000} running targetMs={100_000} />)
      expect(moves.clay).toHaveLength(3)
      // The two layers only swap colors while they move as one.
      expect(moves.lift).toEqual(moves.clay)
    } finally {
      if (original) {
        Object.defineProperty(HTMLElement.prototype, 'animate', original)
      } else {
        Reflect.deleteProperty(HTMLElement.prototype, 'animate')
      }
    }
  })
})
