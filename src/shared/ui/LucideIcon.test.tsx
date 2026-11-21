import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { LucideIcon, type LucideIconName } from './LucideIcon'

const names: readonly LucideIconName[] = [
  'settings',
  'timer',
  'list',
  'ellipsis',
  'arrow-left',
  'x',
  'undo-2',
  'download',
  'upload',
]

describe('LucideIcon', () => {
  it.each(names)('renders %s from the shared Lucide icon set', (name) => {
    const { container } = render(<LucideIcon name={name} size={18} />)
    const icon = container.querySelector(`svg[data-lucide="${name}"]`)

    expect(icon).toHaveAttribute('aria-hidden', 'true')
    expect(icon).toHaveAttribute('focusable', 'false')
    expect(icon).toHaveAttribute('stroke', 'currentColor')
    expect(icon).toHaveAttribute('width', '18')
    expect(icon).toHaveAttribute('height', '18')
    expect(icon?.children.length).toBeGreaterThan(0)
    expect(screen.queryByRole('img')).toBeNull()
  })
})
