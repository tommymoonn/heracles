import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { LucideIcon, type LucideIconName } from './LucideIcon'

const names: readonly LucideIconName[] = [
  'timer',
  'list',
  'settings',
  'ellipsis',
  'arrow-left',
  'arrow-right',
  'chevron-left',
  'chevron-right',
  'x',
  'undo-2',
  'check',
  'play',
  'pause',
  'plus',
  'minus',
  'download',
  'upload',
]

describe('LucideIcon', () => {
  it.each(names)('renders a nonempty, decorative %s icon', (name) => {
    const { container } = render(<LucideIcon name={name} size={18} />)
    const icon = container.querySelector('svg')

    expect(icon).toHaveAttribute('aria-hidden', 'true')
    expect(icon).toHaveAttribute('focusable', 'false')
    expect(icon).toHaveAttribute('width', '18')
    expect(icon).toHaveAttribute('height', '18')
    expect(icon?.children.length).toBeGreaterThan(0)
    expect(screen.queryByRole('img')).toBeNull()
  })
})
