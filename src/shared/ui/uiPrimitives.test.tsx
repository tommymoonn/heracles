import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'

import { Button } from './Button'
import { Dialog } from './Dialog'
import { Field } from './Field'
import { IconButton } from './IconButton'
import { SegmentedControl } from './SegmentedControl'

describe('UI primitives', () => {
  it('uses native buttons with safe default button semantics', () => {
    render(
      <>
        <Button>Complete set</Button>
        <IconButton label="Open settings">⚙</IconButton>
      </>,
    )

    expect(
      screen.getByRole('button', { name: 'Complete set' }),
    ).toHaveAttribute('type', 'button')
    expect(
      screen.getByRole('button', { name: 'Open settings' }),
    ).toHaveAttribute('type', 'button')
  })

  it('associates field labels, descriptions, and errors with the native input', () => {
    render(
      <Field
        id="rest-duration"
        label="Default rest duration"
        description="Used for new rests."
        error="Enter a duration."
        inputProps={{ inputMode: 'numeric' }}
      />,
    )

    const input = screen.getByLabelText('Default rest duration')

    expect(input).toHaveAccessibleDescription(
      'Used for new rests. Enter a duration.',
    )
    expect(input).toHaveAttribute('aria-invalid', 'true')
  })

  it('uses native radio semantics for segmented single selection', () => {
    const onChange = vi.fn()

    render(
      <SegmentedControl
        label="Records view"
        name="records-view"
        value="list"
        options={[
          { value: 'list', label: 'List' },
          { value: 'calendar', label: 'Calendar' },
        ]}
        onChange={onChange}
      />,
    )

    const list = screen.getByRole('radio', { name: 'List' })
    const calendar = screen.getByRole('radio', { name: 'Calendar' })

    expect(list).toBeChecked()
    calendar.focus()
    expect(calendar).toHaveFocus()

    fireEvent.click(calendar)
    expect(onChange).toHaveBeenCalledWith('calendar')
  })

  it('keeps segmented options as a native, focusable radio group', () => {
    render(
      <SegmentedControl
        label="Records view"
        name="records-view-keyboard"
        value="list"
        options={[
          { value: 'list', label: 'List' },
          { value: 'calendar', label: 'Calendar', disabled: true },
        ]}
        onChange={() => undefined}
      />,
    )

    const list = screen.getByRole('radio', { name: 'List' })
    const calendar = screen.getByRole('radio', { name: 'Calendar' })
    expect(list).toHaveAttribute('type', 'radio')
    expect(list).toBeChecked()
    expect(calendar).toBeDisabled()
    list.focus()
    expect(list).toHaveFocus()
  })

  it('opens a native modal dialog and restores focus after dismissal', () => {
    function DialogHarness() {
      const [open, setOpen] = useState(false)

      return (
        <>
          <Button onClick={() => setOpen(true)}>Open dialog</Button>
          <Dialog
            open={open}
            title="Confirm action"
            onClose={() => setOpen(false)}
          >
            <p>Review the action before continuing.</p>
          </Dialog>
        </>
      )
    }

    render(<DialogHarness />)

    const trigger = screen.getByRole('button', { name: 'Open dialog' })
    trigger.focus()
    fireEvent.click(trigger)

    const dialog = screen.getByRole('dialog', { name: 'Confirm action' })
    const close = screen.getByRole('button', { name: 'Close dialog' })
    expect(dialog).toHaveAttribute('open')
    expect(close).toHaveFocus()

    fireEvent.click(close)

    expect(screen.queryByRole('dialog', { name: 'Confirm action' })).toBeNull()
    expect(trigger).toHaveFocus()
  })

  it('closes on the native cancel event and restores focus to the opener', () => {
    function DialogHarness() {
      const [open, setOpen] = useState(false)

      return (
        <>
          <Button onClick={() => setOpen(true)}>Open dialog</Button>
          <Dialog
            open={open}
            title="Escape dialog"
            onClose={() => setOpen(false)}
          >
            <p>Escape closes this dialog.</p>
          </Dialog>
        </>
      )
    }

    render(<DialogHarness />)

    const trigger = screen.getByRole('button', { name: 'Open dialog' })
    trigger.focus()
    fireEvent.click(trigger)
    const dialog = screen.getByRole('dialog', { name: 'Escape dialog' })

    fireEvent(dialog, new Event('cancel', { bubbles: false, cancelable: true }))

    expect(screen.queryByRole('dialog', { name: 'Escape dialog' })).toBeNull()
    expect(trigger).toHaveFocus()
  })
})
