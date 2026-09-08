import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { BlockingConfirmation } from './BlockingConfirmation'

describe('BlockingConfirmation', () => {
  it('owns the blocking surface relationship and focuses its title', () => {
    render(
      <BlockingConfirmation
        confirmLabel="Delete item"
        description="This permanently removes the item."
        onCancel={() => undefined}
        onConfirm={() => undefined}
        pendingConfirmLabel="Deleting…"
        title="Delete item?"
      />,
    )

    const title = screen.getByRole('heading', { name: 'Delete item?' })
    const surface = title.closest('[data-app-blocking-surface]')
    expect(surface).not.toBeNull()
    if (!surface) throw new Error('Expected the shared blocking surface.')

    expect(surface).toHaveAttribute('aria-labelledby', title.id)
    const description = screen.getByText('This permanently removes the item.')
    expect(surface).toHaveAttribute('aria-describedby', description.id)
    expect(title).toHaveFocus()
  })

  it('presents destructive confirmation before Cancel and delegates actions', () => {
    const onConfirm = vi.fn()
    const onCancel = vi.fn()
    render(
      <BlockingConfirmation
        confirmLabel="Delete item"
        description="This permanently removes the item."
        onCancel={onCancel}
        onConfirm={onConfirm}
        pendingConfirmLabel="Deleting…"
        title="Delete item?"
      />,
    )

    const surface = screen
      .getByRole('heading', { name: 'Delete item?' })
      .closest('[data-app-blocking-surface]')
    expect(surface).not.toBeNull()
    if (!(surface instanceof HTMLElement)) {
      throw new Error('Expected the shared blocking surface.')
    }

    expect(
      within(surface)
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toEqual(['Delete item', 'Cancel'])

    fireEvent.click(screen.getByRole('button', { name: 'Delete item' }))
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onConfirm).toHaveBeenCalledTimes(1)
    expect(onCancel).toHaveBeenCalledTimes(1)
  })

  it('disables both actions while pending and exposes the pending label', () => {
    render(
      <BlockingConfirmation
        confirmLabel="Delete item"
        description="This permanently removes the item."
        onCancel={() => undefined}
        onConfirm={() => undefined}
        pending
        pendingConfirmLabel="Deleting…"
        title="Delete item?"
      />,
    )

    const surface = screen
      .getByRole('heading', { name: 'Delete item?' })
      .closest('[data-app-blocking-surface]')
    expect(surface).toHaveAttribute('aria-busy', 'true')
    expect(screen.getByRole('button', { name: 'Deleting…' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled()
  })

  it('announces feature-owned error content', () => {
    render(
      <BlockingConfirmation
        confirmLabel="Delete item"
        description="This permanently removes the item."
        error="Unable to delete the item. Try again."
        onCancel={() => undefined}
        onConfirm={() => undefined}
        pendingConfirmLabel="Deleting…"
        title="Delete item?"
      />,
    )

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Unable to delete the item. Try again.',
    )
  })
})
