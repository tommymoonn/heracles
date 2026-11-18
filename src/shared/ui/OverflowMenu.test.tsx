import { fireEvent, render, screen } from '@testing-library/react'
import { createRef } from 'react'
import { describe, expect, it, vi } from 'vitest'

import { OverflowMenu } from './OverflowMenu'

function renderMenu(
  overrides: Partial<React.ComponentProps<typeof OverflowMenu>> = {},
) {
  const onFirst = vi.fn()
  const onSecond = vi.fn()

  render(
    <>
      <OverflowMenu
        items={[
          { label: 'First action', onSelect: onFirst },
          { label: 'Second action', onSelect: onSecond },
        ]}
        menuLabel="Test actions"
        triggerLabel="More test actions"
        {...overrides}
      />
      <button type="button">Outside target</button>
    </>,
  )

  return { onFirst, onSecond }
}

describe('OverflowMenu', () => {
  it('exposes truthful menu-button semantics and focuses the first enabled item', () => {
    renderMenu({
      items: [
        { disabled: true, label: 'Unavailable action', onSelect: vi.fn() },
        { label: 'Available action', onSelect: vi.fn() },
      ],
    })

    const trigger = screen.getByRole('button', { name: 'More test actions' })
    expect(trigger).toHaveAttribute('aria-haspopup', 'menu')
    expect(trigger).toHaveAttribute('aria-expanded', 'false')

    fireEvent.click(trigger)

    expect(trigger).toHaveAttribute('aria-expanded', 'true')
    expect(
      screen.getByRole('menu', { name: 'Test actions' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('menuitem', { name: 'Unavailable action' }),
    ).toBeDisabled()
    expect(
      screen.getByRole('menuitem', { name: 'Available action' }),
    ).toHaveFocus()
  })

  it('opens from ArrowDown/ArrowUp and supports roving menu keyboard navigation', () => {
    renderMenu({
      items: [
        { label: 'First action', onSelect: vi.fn() },
        { disabled: true, label: 'Disabled action', onSelect: vi.fn() },
        { label: 'Last action', onSelect: vi.fn() },
      ],
    })

    const trigger = screen.getByRole('button', { name: 'More test actions' })
    trigger.focus()
    fireEvent.keyDown(trigger, { key: 'ArrowUp' })
    expect(screen.getByRole('menuitem', { name: 'Last action' })).toHaveFocus()

    fireEvent.keyDown(screen.getByRole('menu', { name: 'Test actions' }), {
      key: 'ArrowDown',
    })
    expect(screen.getByRole('menuitem', { name: 'First action' })).toHaveFocus()

    fireEvent.keyDown(screen.getByRole('menu', { name: 'Test actions' }), {
      key: 'End',
    })
    expect(screen.getByRole('menuitem', { name: 'Last action' })).toHaveFocus()

    fireEvent.keyDown(screen.getByRole('menu', { name: 'Test actions' }), {
      key: 'Home',
    })
    expect(screen.getByRole('menuitem', { name: 'First action' })).toHaveFocus()
  })

  it('Escape closes and restores focus to the trigger', () => {
    renderMenu()
    const trigger = screen.getByRole('button', { name: 'More test actions' })
    fireEvent.click(trigger)

    fireEvent.keyDown(screen.getByRole('menu', { name: 'Test actions' }), {
      key: 'Escape',
    })

    expect(screen.queryByRole('menu', { name: 'Test actions' })).toBeNull()
    expect(trigger).toHaveFocus()
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
  })

  it('closes before the selected action owns the next focus state', () => {
    render(
      <>
        <OverflowMenu
          items={[
            {
              label: 'Continue',
              onSelect: () =>
                screen
                  .getByRole('button', { name: 'Action destination' })
                  .focus(),
            },
          ]}
          menuLabel="Test actions"
          triggerLabel="More test actions"
        />
        <button type="button">Action destination</button>
      </>,
    )

    fireEvent.click(screen.getByRole('button', { name: 'More test actions' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Continue' }))

    expect(screen.queryByRole('menu', { name: 'Test actions' })).toBeNull()
    expect(
      screen.getByRole('button', { name: 'Action destination' }),
    ).toHaveFocus()
  })

  it('pointer interaction outside closes without restoring trigger focus', () => {
    renderMenu()
    const trigger = screen.getByRole('button', { name: 'More test actions' })
    const outside = screen.getByRole('button', { name: 'Outside target' })
    fireEvent.click(trigger)

    fireEvent.pointerDown(outside)
    outside.focus()

    expect(screen.queryByRole('menu', { name: 'Test actions' })).toBeNull()
    expect(outside).toHaveFocus()
  })

  it('focus moving elsewhere closes without stealing focus back', () => {
    renderMenu()
    const trigger = screen.getByRole('button', { name: 'More test actions' })
    const outside = screen.getByRole('button', { name: 'Outside target' })
    fireEvent.click(trigger)

    fireEvent.blur(screen.getByRole('menuitem', { name: 'First action' }), {
      relatedTarget: outside,
    })
    outside.focus()

    expect(screen.queryByRole('menu', { name: 'Test actions' })).toBeNull()
    expect(outside).toHaveFocus()
  })

  it('Tab closes while allowing focus to move forward naturally', () => {
    renderMenu()
    const trigger = screen.getByRole('button', { name: 'More test actions' })
    const outside = screen.getByRole('button', { name: 'Outside target' })
    fireEvent.click(trigger)

    const firstItem = screen.getByRole('menuitem', { name: 'First action' })
    expect(firstItem).toHaveFocus()
    fireEvent.keyDown(firstItem, { key: 'Tab' })
    fireEvent.blur(firstItem, { relatedTarget: outside })
    outside.focus()

    expect(screen.queryByRole('menu', { name: 'Test actions' })).toBeNull()
    expect(outside).toHaveFocus()
  })

  it('Shift+Tab closes when focus moves naturally back to the trigger', () => {
    renderMenu()
    const trigger = screen.getByRole('button', { name: 'More test actions' })
    fireEvent.click(trigger)

    const firstItem = screen.getByRole('menuitem', { name: 'First action' })
    expect(firstItem).toHaveFocus()
    fireEvent.keyDown(firstItem, { key: 'Tab', shiftKey: true })
    fireEvent.blur(firstItem, { relatedTarget: trigger })
    trigger.focus()

    expect(screen.queryByRole('menu', { name: 'Test actions' })).toBeNull()
    expect(trigger).toHaveFocus()
  })

  it('a disabled trigger cannot open and forwards its ref to the trigger button', () => {
    const triggerRef = createRef<HTMLButtonElement>()
    render(
      <OverflowMenu
        disabled
        items={[{ label: 'First action', onSelect: vi.fn() }]}
        menuLabel="Test actions"
        ref={triggerRef}
        triggerLabel="More test actions"
      />,
    )

    const trigger = screen.getByRole('button', { name: 'More test actions' })
    expect(trigger).toBeDisabled()
    expect(triggerRef.current).toBe(trigger)
    fireEvent.click(trigger)
    expect(screen.queryByRole('menu')).toBeNull()
  })

  it('uses the semantic danger treatment for destructive menu actions', () => {
    renderMenu({
      items: [
        {
          label: 'Delete item',
          onSelect: vi.fn(),
          variant: 'danger',
        },
      ],
    })

    fireEvent.click(screen.getByRole('button', { name: 'More test actions' }))
    expect(screen.getByRole('menuitem', { name: 'Delete item' })).toHaveClass(
      'text-danger',
    )
  })
})
