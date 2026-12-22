import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { SetTally } from './SetTally'

function every(seconds: number, count: number) {
  return Array.from({ length: count }, (_, set) => (set + 1) * seconds * 1_000)
}

function gaps(tally: HTMLElement) {
  return [...tally.querySelectorAll<HTMLElement>('[data-stroke]')].map(
    (stroke) => Number(stroke.style.getPropertyValue('--gap')),
  )
}

describe('SetTally', () => {
  it('starts a new row after twelve sets', () => {
    render(<SetTally completedAtMs={every(120, 12)} showNext />)

    const tally = screen.getByRole('img', { name: '12 sets done' })
    const rows = [...tally.querySelectorAll('[data-tally-row]')]
    expect(rows.map((row) => row.children.length)).toEqual([12, 1])
    expect(tally.querySelectorAll('[data-stroke="next"]')).toHaveLength(1)
  })

  it('spaces strokes by the time between sets, within limits', () => {
    render(<SetTally completedAtMs={[10_000, 110_000, 250_000, 252_000]} />)

    const [first, short, long, instant] = gaps(screen.getByRole('img'))
    expect(first).toBe(0)
    expect(short).toBeLessThan(long ?? 0)
    // Back-to-back sets still read as two strokes.
    expect(instant).toBeGreaterThan(0)
  })
})
