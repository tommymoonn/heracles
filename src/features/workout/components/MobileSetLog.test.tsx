import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { getCurrentSessionLogRows } from '../model/currentSessionLog'
import {
  initialWorkoutState,
  transitionWorkout,
  type WorkoutState,
} from '../model/workoutState'
import { MobileSetLog } from './MobileSetLog'

function buildTwoSetRestingState(): WorkoutState {
  let state: WorkoutState = transitionWorkout(initialWorkoutState, {
    type: 'workoutStarted',
    atMs: 1_000,
    sessionId: 'session-mobile-log',
  })
  state = transitionWorkout(state, {
    type: 'setCompleted',
    atMs: 2_000,
    setId: 'set-one',
    restTargetMs: 10_000,
  })
  return transitionWorkout(state, {
    type: 'setCompleted',
    atMs: 5_000,
    setId: 'set-two',
    restTargetMs: 10_000,
  })
}

describe('MobileSetLog', () => {
  it('renders the shared current-session rows as a stacked list rather than a table', () => {
    const rows = getCurrentSessionLogRows(buildTwoSetRestingState(), 5_500)

    render(<MobileSetLog onClose={() => undefined} rows={rows} />)

    expect(screen.getByRole('heading', { name: 'Set log' })).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: 'Current session' }),
    ).toBeInTheDocument()
    expect(
      screen.getAllByText(/Set [12]/).map((node) => node.textContent),
    ).toEqual(['Set 2', 'Set 1'])
    expect(screen.getByText('Completed 00:04')).toBeInTheDocument()
    expect(screen.getByText('Completed 00:01')).toBeInTheDocument()
    expect(screen.getByText('Live interval')).toBeInTheDocument()
    expect(screen.queryByRole('table')).toBeNull()
    expect(screen.getByRole('list')).toBeInTheDocument()
  })

  it('renders a coherent empty state before the first set is completed', () => {
    render(<MobileSetLog onClose={() => undefined} rows={[]} />)

    expect(screen.getByRole('heading', { name: 'Set log' })).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: 'Current session' }),
    ).toBeInTheDocument()
    expect(screen.getByText('No sets yet')).toBeInTheDocument()
    expect(screen.queryByRole('list')).toBeNull()
  })

  it('uses one close path for the close control and Back to workout action', () => {
    const onClose = vi.fn()
    const rows = getCurrentSessionLogRows(buildTwoSetRestingState(), 5_500)

    render(<MobileSetLog onClose={onClose} rows={rows} />)

    fireEvent.click(screen.getByRole('button', { name: 'Close set log' }))
    fireEvent.click(screen.getByRole('button', { name: 'Back to workout' }))

    expect(onClose).toHaveBeenCalledTimes(2)
  })

  it('keeps rare row actions behind a native keyboard-focusable overflow target when a safe owner is supplied', () => {
    const rows = getCurrentSessionLogRows(buildTwoSetRestingState(), 5_500)
    const onActionRequested = vi.fn()

    render(
      <MobileSetLog
        onActionRequested={onActionRequested}
        onClose={() => undefined}
        rows={rows}
      />,
    )

    const overflow = screen.getByRole('button', { name: 'Set 2 actions' })
    overflow.focus()
    expect(overflow).toHaveFocus()

    fireEvent.click(overflow)
    expect(onActionRequested).toHaveBeenCalledWith('set-two', 'delete-set')
    expect(screen.queryByRole('button', { name: 'Set 1 actions' })).toBeNull()
  })
})
