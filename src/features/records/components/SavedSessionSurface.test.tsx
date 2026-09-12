import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { StrictMode, useState } from 'react'
import { describe, expect, it, vi } from 'vitest'

import type { CompletedWorkoutState } from '../../workout'
import { SavedSessionSurface } from './SavedSessionSurface'

function completedSession(id = 'session-42'): CompletedWorkoutState {
  return {
    status: 'completed',
    finishedAtMs: 61_000,
    session: {
      id,
      startedAtMs: 1_000,
      accumulatedPauseMs: 0,
      liveEventFloorAtMs: 61_000,
      sets: [
        {
          id: 'set-1',
          setNumber: 1,
          completedAtMs: 11_000,
          activeElapsedAtCompletionMs: 10_000,
          restTargetMs: 30_000,
          postSetIntervalMs: 20_000,
        },
        {
          id: 'set-2',
          setNumber: 2,
          completedAtMs: 31_000,
          activeElapsedAtCompletionMs: 30_000,
          restTargetMs: 30_000,
          postSetIntervalMs: 30_000,
        },
      ],
    },
  }
}

function deferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void
  const promise = new Promise<T>((promiseResolve) => {
    resolve = promiseResolve
  })

  return { promise, resolve }
}

describe('SavedSessionSurface', () => {
  it('places the sole Back to Records action in the saved-session heading row', async () => {
    const onBack = vi.fn()
    render(
      <SavedSessionSurface
        deleteSession={vi.fn()}
        loadSession={async () => completedSession()}
        onBack={onBack}
        onDeleted={() => undefined}
        sessionId="session-42"
      />,
    )

    await screen.findByText('Set 1')
    const heading = screen.getByRole('heading', { name: 'Saved session' })
    const header = heading.closest('header')
    expect(header).not.toBeNull()
    if (!header) throw new Error('Expected the Saved session heading row.')

    const back = within(header).getByRole('button', { name: 'Back to Records' })
    expect(screen.getAllByRole('button', { name: 'Back to Records' })).toEqual([
      back,
    ])

    fireEvent.click(back)
    expect(onBack).toHaveBeenCalledTimes(1)
  })

  it('loads immutable timing-only set detail with completion points and rest targets', async () => {
    render(
      <SavedSessionSurface
        deleteSession={vi.fn()}
        loadSession={async () => completedSession()}
        onBack={() => undefined}
        onDeleted={() => undefined}
        sessionId="session-42"
      />,
    )

    expect(screen.getByRole('heading', { name: 'Saved session' })).toHaveFocus()
    expect(await screen.findByText('Set 1')).toBeInTheDocument()
    expect(screen.getByText('Set 2')).toBeInTheDocument()
    expect(screen.getByText('00:10')).toBeInTheDocument()
    expect(screen.getAllByText('Rest target')).toHaveLength(2)
    for (const setRow of screen.getAllByRole('listitem')) {
      const targetLabel = within(setRow).getByText('Rest target')
      const targetField = targetLabel.closest('div')
      expect(targetField).not.toBeNull()
      if (!targetField) throw new Error('Expected a Rest target field.')
      expect(within(targetField).getByText('00:30')).toBeInTheDocument()
    }
    expect(screen.queryByText(/rest intervals?/i)).toBeNull()
    expect(screen.queryByText('00:20')).toBeNull()
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(screen.queryByRole('spinbutton')).toBeNull()
  })

  it('presents concise confirm-then-cancel delete content', async () => {
    render(
      <SavedSessionSurface
        deleteSession={vi.fn(async () => undefined)}
        loadSession={async () => completedSession()}
        onBack={() => undefined}
        onDeleted={() => undefined}
        sessionId="session-42"
      />,
    )

    await screen.findByText('Set 1')
    fireEvent.click(
      screen.getByRole('button', { name: 'More session actions' }),
    )
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete session' }))

    const confirmationHeading = screen.getByRole('heading', {
      name: 'Delete saved session?',
    })
    expect(confirmationHeading).toBeInTheDocument()
    expect(
      confirmationHeading.closest('[data-app-blocking-surface]'),
    ).not.toBeNull()
    expect(
      screen.getByText(
        'This permanently removes this completed session from Records.',
      ),
    ).toBeInTheDocument()
    expect(screen.queryByText('Destructive action')).toBeNull()
    expect(
      screen.getAllByRole('button').map((button) => button.textContent),
    ).toEqual(['Delete session', 'Cancel'])
  })

  it('keeps whole-session Delete behind overflow and Cancel leaves the session untouched', async () => {
    const deleteSession = vi.fn(async () => undefined)
    render(
      <SavedSessionSurface
        deleteSession={deleteSession}
        loadSession={async () => completedSession()}
        onBack={() => undefined}
        onDeleted={() => undefined}
        sessionId="session-42"
      />,
    )

    await screen.findByText('Set 1')
    expect(screen.queryByRole('button', { name: 'Delete session' })).toBeNull()
    const actionTrigger = screen.getByRole('button', {
      name: 'More session actions',
    })
    expect(actionTrigger).toHaveAttribute('aria-haspopup', 'menu')
    expect(actionTrigger).toHaveAttribute('aria-expanded', 'false')

    fireEvent.click(actionTrigger)
    expect(actionTrigger).toHaveAttribute('aria-expanded', 'true')
    expect(
      screen.getByRole('menuitem', { name: 'Delete session' }),
    ).toHaveFocus()
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete session' }))
    expect(
      screen.queryByRole('menu', { name: 'Saved session actions' }),
    ).toBeNull()

    expect(
      screen.getByRole('heading', { name: 'Delete saved session?' }),
    ).toHaveFocus()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(deleteSession).not.toHaveBeenCalled()
    expect(screen.getByText('Set 1')).toBeInTheDocument()
    await vi.waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'More session actions' }),
      ).toHaveFocus(),
    )
  })

  it('confirms deletion for only the stable session id and reports completion', async () => {
    const deleteSession = vi.fn(async () => undefined)
    const onDeleted = vi.fn()
    render(
      <SavedSessionSurface
        deleteSession={deleteSession}
        loadSession={async () => completedSession('target-session')}
        onBack={() => undefined}
        onDeleted={onDeleted}
        sessionId="target-session"
      />,
    )

    await screen.findByText('Set 1')
    fireEvent.click(
      screen.getByRole('button', { name: 'More session actions' }),
    )
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete session' }))
    fireEvent.click(screen.getByRole('button', { name: 'Delete session' }))

    expect(deleteSession).toHaveBeenCalledWith('target-session')
    await vi.waitFor(() => expect(onDeleted).toHaveBeenCalledTimes(1))
  })

  it('can apply a later lower-risk confirmation policy without exposing a primary Delete action', async () => {
    const deleteSession = vi.fn(async () => undefined)
    const onDeleted = vi.fn()
    render(
      <SavedSessionSurface
        deleteConfirmationRequired={false}
        deleteSession={deleteSession}
        loadSession={async () => completedSession()}
        onBack={() => undefined}
        onDeleted={onDeleted}
        sessionId="session-42"
      />,
    )

    await screen.findByText('Set 1')
    fireEvent.click(
      screen.getByRole('button', { name: 'More session actions' }),
    )
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete session' }))

    expect(
      screen.queryByRole('heading', { name: 'Delete saved session?' }),
    ).toBeNull()
    expect(deleteSession).toHaveBeenCalledWith('session-42')
    await vi.waitFor(() => expect(onDeleted).toHaveBeenCalledTimes(1))
  })

  it('keeps an unconfirmed delete failure visible and retryable without leaving the saved session', async () => {
    const deleteSession = vi
      .fn<(sessionId: string) => Promise<void>>()
      .mockRejectedValueOnce(new Error('delete failed'))
      .mockResolvedValueOnce(undefined)
    const onDeleted = vi.fn()
    render(
      <SavedSessionSurface
        deleteConfirmationRequired={false}
        deleteSession={deleteSession}
        loadSession={async () => completedSession()}
        onBack={() => undefined}
        onDeleted={onDeleted}
        sessionId="session-42"
      />,
    )

    await screen.findByText('Set 1')
    fireEvent.click(
      screen.getByRole('button', { name: 'More session actions' }),
    )
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete session' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Unable to delete this saved session. Try again.',
    )
    expect(screen.getByText('Set 1')).toBeInTheDocument()
    expect(onDeleted).not.toHaveBeenCalled()

    fireEvent.click(
      screen.getByRole('button', { name: 'More session actions' }),
    )
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete session' }))

    await vi.waitFor(() => expect(onDeleted).toHaveBeenCalledTimes(1))
    expect(deleteSession).toHaveBeenCalledTimes(2)
  })

  it('completes confirmed deletion under Strict Mode and leaves the pending surface exactly once', async () => {
    const deletion = deferred<undefined>()
    const deleteSession = vi.fn(() => deletion.promise)
    const onDeleted = vi.fn()

    function StrictModeDeleteHarness() {
      const [deleted, setDeleted] = useState(false)

      if (deleted) return <p>Records returned</p>

      return (
        <SavedSessionSurface
          deleteSession={deleteSession}
          loadSession={async () => completedSession()}
          onBack={() => undefined}
          onDeleted={() => {
            onDeleted()
            setDeleted(true)
          }}
          sessionId="session-42"
        />
      )
    }

    render(
      <StrictMode>
        <StrictModeDeleteHarness />
      </StrictMode>,
    )

    await screen.findByText('Set 1')
    fireEvent.click(
      screen.getByRole('button', { name: 'More session actions' }),
    )
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete session' }))
    fireEvent.click(screen.getByRole('button', { name: 'Delete session' }))

    expect(deleteSession).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: 'Deleting…' })).toBeDisabled()

    await act(async () => {
      deletion.resolve(undefined)
      await deletion.promise
    })

    expect(await screen.findByText('Records returned')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Deleting…' })).toBeNull()
    expect(onDeleted).toHaveBeenCalledTimes(1)
  })

  it('does not report deletion after unmount when the pending operation settles', async () => {
    const deletion = deferred<undefined>()
    const onDeleted = vi.fn()
    const { unmount } = render(
      <StrictMode>
        <SavedSessionSurface
          deleteSession={() => deletion.promise}
          loadSession={async () => completedSession()}
          onBack={() => undefined}
          onDeleted={onDeleted}
          sessionId="session-42"
        />
      </StrictMode>,
    )

    await screen.findByText('Set 1')
    fireEvent.click(
      screen.getByRole('button', { name: 'More session actions' }),
    )
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete session' }))
    fireEvent.click(screen.getByRole('button', { name: 'Delete session' }))

    unmount()
    await act(async () => {
      deletion.resolve(undefined)
      await deletion.promise
    })

    expect(onDeleted).not.toHaveBeenCalled()
  })

  it('keeps the existing confirmed-delete failure state visible and retryable', async () => {
    const deleteSession = vi
      .fn<(sessionId: string) => Promise<void>>()
      .mockRejectedValueOnce(new Error('delete failed'))
      .mockResolvedValueOnce(undefined)
    const onDeleted = vi.fn()
    render(
      <SavedSessionSurface
        deleteSession={deleteSession}
        loadSession={async () => completedSession()}
        onBack={() => undefined}
        onDeleted={onDeleted}
        sessionId="session-42"
      />,
    )

    await screen.findByText('Set 1')
    fireEvent.click(
      screen.getByRole('button', { name: 'More session actions' }),
    )
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete session' }))
    fireEvent.click(screen.getByRole('button', { name: 'Delete session' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Unable to delete this saved session. Try again.',
    )
    expect(
      screen.getByRole('heading', { name: 'Delete saved session?' }),
    ).toBeInTheDocument()
    expect(onDeleted).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Delete session' }))
    await vi.waitFor(() => expect(onDeleted).toHaveBeenCalledTimes(1))
  })
})
