import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { FixedDigits } from './FixedDigits'

describe('FixedDigits', () => {
  it('exposes the value once as text and draws each digit in a fixed cell', () => {
    const { container } = render(<FixedDigits value="Rest 01:29" />)

    expect(screen.getAllByText('Rest 01:29')).toHaveLength(1)
    const cells = container.querySelectorAll('[data-digit]')
    expect([...cells].map((cell) => cell.getAttribute('data-digit'))).toEqual([
      '0',
      '1',
      '2',
      '9',
    ])
    // Cells hold no text nodes, so text queries cannot match them twice.
    expect([...cells].every((cell) => cell.textContent === '')).toBe(true)
  })

  it('renders digit-free values once, without a hidden duplicate', () => {
    const { container } = render(<FixedDigits value="Working" />)

    expect(screen.getAllByText('Working')).toHaveLength(1)
    expect(container.querySelector('[aria-hidden="true"]')).toBeNull()
  })
})
