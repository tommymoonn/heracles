import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { BlockingConfirmation } from './BlockingConfirmation'

describe('BlockingConfirmation', () => {
  it('composes a labelled native dialog and focuses the safe action first', () => {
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

    const dialog = screen.getByRole('dialog', { name: 'Delete item?' })
    expect(dialog).toHaveAttribute('data-app-blocking-surface')
    expect(dialog).toHaveAttribute('aria-busy', 'false')
    expect(dialog).toHaveAttribute('open')

    const title = within(dialog).getByRole('heading', { name: 'Delete item?' })
    const description = within(dialog).getByText(
      'This permanently removes the item.',
    )
    expect(dialog).toHaveAttribute('aria-labelledby', title.id)
    expect(dialog).toHaveAttribute('aria-describedby', description.id)
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toHaveFocus()
    expect(
      within(dialog).queryByRole('button', { name: 'Close dialog' }),
    ).toBeNull()
  })

  it('presents Cancel before the destructive action and delegates both callbacks', () => {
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

    const dialog = screen.getByRole('dialog', { name: 'Delete item?' })
    expect(
      within(dialog)
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toEqual(['Cancel', 'Delete item'])

    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete item' }))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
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

    const dialog = screen.getByRole('dialog', { name: 'Delete item?' })
    expect(dialog).toHaveAttribute('aria-busy', 'true')
    expect(
      within(dialog).getByRole('button', { name: 'Cancel' }),
    ).toBeDisabled()
    expect(
      within(dialog).getByRole('button', { name: 'Deleting…' }),
    ).toBeDisabled()
  })

  it('announces feature-owned error content inside the dialog', () => {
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

    const dialog = screen.getByRole('dialog', { name: 'Delete item?' })
    expect(within(dialog).getByRole('alert')).toHaveTextContent(
      'Unable to delete the item. Try again.',
    )
  })
})
