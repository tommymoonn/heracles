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
    const rows = getCurrentSessionLogRows(buildTwoSetRestingState())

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
    expect(screen.getAllByText('Rest target')).toHaveLength(2)
    expect(screen.getAllByText('00:10')).toHaveLength(2)
    expect(screen.queryByText(/(?:rest|live|paused) interval/i)).toBeNull()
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

  it('uses one top-level Back affordance as the only return owner', () => {
    const onClose = vi.fn()
    const rows = getCurrentSessionLogRows(buildTwoSetRestingState())

    render(<MobileSetLog onClose={onClose} rows={rows} />)

    const back = screen.getByRole('button', { name: 'Back' })
    expect(back).toHaveFocus()
    expect(screen.queryByRole('button', { name: 'Close set log' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Back to workout' })).toBeNull()

    fireEvent.click(back)

    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('exposes one direct undo control for only the newest set', () => {
    const rows = getCurrentSessionLogRows(buildTwoSetRestingState())
    const onUndoRequested = vi.fn()

    render(
      <MobileSetLog
        onClose={() => undefined}
        onUndoRequested={onUndoRequested}
        rows={rows}
      />,
    )

    const undo = screen.getByRole('button', {
      name: 'Undo Set 2 completion',
    })
    expect(undo).toHaveAttribute('title', 'Undo Set 2 completion')
    expect(undo).toHaveAttribute('data-ui', 'icon-button')
    expect(
      screen.queryByRole('button', { name: 'Undo Set 1 completion' }),
    ).toBeNull()

    fireEvent.click(undo)

    expect(onUndoRequested).toHaveBeenCalledWith('set-two')
    expect(screen.queryByRole('menu')).toBeNull()
  })
})
