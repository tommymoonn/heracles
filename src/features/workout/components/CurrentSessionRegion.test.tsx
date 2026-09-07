import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { getCurrentSessionLogRows } from '../model/currentSessionLog'
import {
  initialWorkoutState,
  transitionWorkout,
  type WorkoutState,
} from '../model/workoutState'
import { CurrentSessionRegion } from './CurrentSessionRegion'

function buildTwoSetRestingState(): WorkoutState {
  let state: WorkoutState = transitionWorkout(initialWorkoutState, {
    type: 'workoutStarted',
    atMs: 1_000,
    sessionId: 'session-desktop',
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

describe('CurrentSessionRegion', () => {
  it('renders newest-first desktop rows from the shared Phase 0.1.0.17 model', () => {
    const rows = getCurrentSessionLogRows(buildTwoSetRestingState(), 5_500)

    render(<CurrentSessionRegion rows={rows} />)

    expect(
      screen.getByRole('heading', { name: 'Current session' }),
    ).toBeInTheDocument()
    expect(
      screen.getAllByText(/Set [12]/).map((node) => node.textContent),
    ).toEqual(['Set 2', 'Set 1'])
    expect(screen.getByText('Completed 00:04')).toBeInTheDocument()
    expect(screen.getByText('Completed 00:01')).toBeInTheDocument()
    expect(screen.getByText('Live interval')).toBeInTheDocument()
    expect(screen.getByText('00:03')).toBeInTheDocument()
  })

  it('keeps the desktop Current Session region present with a restrained zero-set state', () => {
    render(<CurrentSessionRegion rows={[]} />)

    expect(
      screen.getByRole('heading', { name: 'Current session' }),
    ).toBeInTheDocument()
    expect(screen.getByText('No sets yet')).toBeInTheDocument()
    expect(screen.queryByRole('list')).toBeNull()
  })

  it('renders a coherent first-set live interval', () => {
    let state: WorkoutState = transitionWorkout(initialWorkoutState, {
      type: 'workoutStarted',
      atMs: 1_000,
      sessionId: 'session-first-set',
    })
    state = transitionWorkout(state, {
      type: 'setCompleted',
      atMs: 2_000,
      setId: 'set-first',
      restTargetMs: 10_000,
    })

    render(
      <CurrentSessionRegion rows={getCurrentSessionLogRows(state, 2_750)} />,
    )

    expect(screen.getByText('Set 1')).toBeInTheDocument()
    expect(screen.getByText('Completed 00:01')).toBeInTheDocument()
    expect(screen.getByText('Live interval')).toBeInTheDocument()
    expect(screen.getByText('00:00')).toBeInTheDocument()
  })

  it('can expose the shared overflow request through a native keyboard-focusable button when a safe owner is provided', () => {
    const rows = getCurrentSessionLogRows(buildTwoSetRestingState(), 5_500)
    const onActionRequested = vi.fn()

    render(
      <CurrentSessionRegion
        onActionRequested={onActionRequested}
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

  it('does not expose a destructive overflow affordance without its later safe action owner', () => {
    const rows = getCurrentSessionLogRows(buildTwoSetRestingState(), 5_500)

    render(<CurrentSessionRegion rows={rows} />)

    expect(screen.queryByRole('button', { name: /actions/i })).toBeNull()
  })
})
