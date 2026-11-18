import { fireEvent, render, screen } from '@testing-library/react'
import { createRef } from 'react'
import { describe, expect, it, vi } from 'vitest'

import { Switch } from './Switch'

describe('Switch', () => {
  it('exposes native button and switch semantics with its controlled value', () => {
    const onCheckedChange = vi.fn()
    const ref = createRef<HTMLButtonElement>()

    render(
      <Switch
        checked
        label="Rest sound"
        onCheckedChange={onCheckedChange}
        ref={ref}
      />,
    )

    const control = screen.getByRole('switch', { name: 'Rest sound' })
    expect(control).toHaveAttribute('type', 'button')
    expect(control).toHaveAttribute('aria-checked', 'true')
    expect(control).toBeChecked()
    expect(control).toBe(ref.current)
    expect(control).toHaveAttribute('data-ui', 'switch')
  })

  it('reports the requested next value without owning the setting state', () => {
    const onCheckedChange = vi.fn()

    render(
      <Switch
        checked={false}
        label="Repeat rest alert"
        onCheckedChange={onCheckedChange}
      />,
    )

    const control = screen.getByRole('switch', { name: 'Repeat rest alert' })
    fireEvent.click(control)

    expect(onCheckedChange).toHaveBeenCalledOnce()
    expect(onCheckedChange).toHaveBeenCalledWith(true)
    expect(control).toHaveAttribute('aria-checked', 'false')
  })

  it('does not emit changes when disabled', () => {
    const onCheckedChange = vi.fn()

    render(
      <Switch
        checked
        disabled
        label="Rest sound"
        onCheckedChange={onCheckedChange}
      />,
    )

    const control = screen.getByRole('switch', { name: 'Rest sound' })
    expect(control).toBeDisabled()
    fireEvent.click(control)
    expect(onCheckedChange).not.toHaveBeenCalled()
  })

  it('keeps description and focus attributes on the switch button', () => {
    render(
      <>
        <p id="switch-help">Repeat the sound during overtime.</p>
        <Switch
          aria-describedby="switch-help"
          checked={false}
          label="Repeat rest alert"
          onCheckedChange={() => undefined}
        />
      </>,
    )

    const control = screen.getByRole('switch', { name: 'Repeat rest alert' })
    expect(control).toHaveAccessibleDescription(
      'Repeat the sound during overtime.',
    )
    control.focus()
    expect(control).toHaveFocus()
  })
})
