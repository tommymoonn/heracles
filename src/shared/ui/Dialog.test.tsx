import { act, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { Dialog, type DialogPresentation } from './Dialog'

type StubAnimation = { finished: Promise<void>; cancel: () => void }

let animations: StubAnimation[] = []
let finish: () => void = () => undefined

beforeEach(() => {
  animations = []
  // happy-dom has no WAAPI. A controllable stub exercises the shipping path:
  // exit animation -> finished -> dialog.close() -> onClose.
  let resolve: () => void = () => undefined
  const finished = new Promise<void>((done) => {
    resolve = done
  })
  finish = () => resolve()
  Object.defineProperty(HTMLElement.prototype, 'animate', {
    configurable: true,
    value: vi.fn(() => {
      const animation = { finished, cancel: vi.fn() }
      animations.push(animation)
      return animation
    }),
  })
})

afterEach(() => {
  Reflect.deleteProperty(HTMLElement.prototype, 'animate')
  vi.restoreAllMocks()
})

async function finishExit() {
  await act(async () => {
    finish()
    await Promise.resolve()
    await Promise.resolve()
  })
}

function Harness({
  onClose,
  presentation = 'modal',
}: Readonly<{ onClose: () => void; presentation?: DialogPresentation }>) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button onClick={() => setOpen(true)} type="button">
        Open
      </button>
      <Dialog
        onClose={() => {
          onClose()
          setOpen(false)
        }}
        open={open}
        presentation={presentation}
        title="Set log"
      >
        <button type="button">Undo last set</button>
        <button data-dialog-close type="button">
          Done
        </button>
      </Dialog>
    </>
  )
}

function openDialog() {
  fireEvent.click(screen.getByRole('button', { name: 'Open' }))
  return screen.getByRole('dialog', { name: 'Set log' }) as HTMLDialogElement
}

describe('Dialog', () => {
  it('animates a self-initiated close, then closes once and restores focus', async () => {
    const onClose = vi.fn()
    render(<Harness onClose={onClose} />)
    const opener = screen.getByRole('button', { name: 'Open' })
    opener.focus()
    const dialog = openDialog()

    fireEvent.click(screen.getByRole('button', { name: 'Done' }))
    // Still open while the exit plays, and inert so nothing else fires.
    expect(dialog.open).toBe(true)
    expect(dialog.inert).toBe(true)
    expect(onClose).not.toHaveBeenCalled()
    // A second request during the exit is ignored.
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))
    expect(animations).toHaveLength(2) // surface + backdrop, started once

    await finishExit()
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(dialog.open).toBe(false)
    expect(dialog.inert).toBe(false)
    expect(
      animations.every(
        (animation) => vi.mocked(animation.cancel).mock.calls.length > 0,
      ),
    ).toBe(true)
    expect(opener).toHaveFocus()
  })

  it('closes on Escape through the same animated path', async () => {
    const onClose = vi.fn()
    render(<Harness onClose={onClose} />)
    const dialog = openDialog()

    fireEvent(dialog, new Event('cancel', { cancelable: true }))
    expect(onClose).not.toHaveBeenCalled()
    await finishExit()
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('dismisses on a backdrop press only when the press started on the backdrop', async () => {
    const onClose = vi.fn()
    render(<Harness onClose={onClose} />)
    const dialog = openDialog()

    // Pressed inside, released over the backdrop: not a dismissal.
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Undo last set' }))
    fireEvent.click(dialog)
    await finishExit()
    expect(onClose).not.toHaveBeenCalled()
    expect(dialog.open).toBe(true)

    fireEvent.pointerDown(dialog)
    fireEvent.click(dialog)
    await finishExit()
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('cancels leftover exit animations when reopened', async () => {
    render(<Harness onClose={vi.fn()} />)
    const dialog = openDialog()
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))
    await finishExit()

    const reopened = openDialog()
    expect(reopened).toBe(dialog)
    expect(reopened.open).toBe(true)
    expect(reopened.inert).toBe(false)
  })

  describe('sheet drag', () => {
    function drag(handle: Element, deltaY: number, durationMs: number) {
      const now = vi.spyOn(performance, 'now')
      now.mockReturnValue(1_000)
      fireEvent.pointerDown(handle, { pointerId: 1, clientY: 100, button: 0 })
      fireEvent.pointerMove(handle, { pointerId: 1, clientY: 100 + deltaY })
      now.mockReturnValue(1_000 + durationMs)
      fireEvent.pointerUp(handle, { pointerId: 1, clientY: 100 + deltaY })
    }

    function openSheet(onClose = vi.fn()) {
      render(<Harness onClose={onClose} presentation="sheet" />)
      const dialog = openDialog()
      const handle = dialog.querySelector('[data-sheet-handle]')
      if (!handle) throw new Error('Sheet handle missing')
      return { dialog, handle, onClose }
    }

    it('dismisses after a long pull', async () => {
      const { handle, onClose } = openSheet()
      drag(handle, 160, 800)
      await finishExit()
      expect(onClose).toHaveBeenCalledTimes(1)
    })

    it('dismisses on a quick flick past the minimum distance', async () => {
      const { handle, onClose } = openSheet()
      drag(handle, 40, 100) // 0.4 px/ms
      await finishExit()
      expect(onClose).toHaveBeenCalledTimes(1)
    })

    it('ignores a jittery tap and snaps back from a short slow drag', async () => {
      const { dialog, handle, onClose } = openSheet()
      drag(handle, 5, 20) // fast but under the minimum distance
      drag(handle, 60, 1_000) // short and slow
      await finishExit()
      expect(onClose).not.toHaveBeenCalled()
      expect(dialog.style.translate).toBe('')
    })

    it('applies friction when dragged upward', () => {
      const { dialog, handle } = openSheet()
      fireEvent.pointerDown(handle, { pointerId: 1, clientY: 300, button: 0 })
      fireEvent.pointerMove(handle, { pointerId: 1, clientY: 100 })
      // 200px of travel moves the sheet only sqrt(200) * 2 ≈ 28px.
      expect(dialog.style.translate).toMatch(/^0(px)? -28\.\d+px$/)
    })
  })
})
