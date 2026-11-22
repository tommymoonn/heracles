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
    const rows = getCurrentSessionLogRows(buildTwoSetRestingState())

    render(<CurrentSessionRegion rows={rows} />)

    expect(screen.getByRole('heading', { name: 'Set log' })).toBeInTheDocument()
    expect(
      screen
        .getAllByRole('listitem')
        .map((row) => row.getAttribute('aria-label')),
    ).toEqual(['Set 2', 'Set 1'])
    expect(screen.getByText('00:04')).toBeInTheDocument()
    expect(screen.getByText('00:01')).toBeInTheDocument()
    expect(screen.getAllByText('Rest target')).toHaveLength(2)
    expect(screen.getAllByText('00:10')).toHaveLength(2)
    expect(screen.queryByText(/(?:rest|live|paused) interval/i)).toBeNull()
  })

  it('keeps the scrollable set log keyboard-focusable with a visible focus outline', () => {
    render(
      <CurrentSessionRegion
        rows={getCurrentSessionLogRows(buildTwoSetRestingState())}
      />,
    )

    const list = screen.getByRole('list', {
      name: 'Completed sets, scrollable',
    })
    expect(list).toHaveAttribute('tabindex', '0')
    expect(list).toHaveClass('focus-visible:outline-2')
    expect(list).toHaveClass('mt-2', 'min-h-0', 'flex-1', 'overflow-y-auto')
    expect(list.parentElement).toHaveClass('flex', 'flex-col')
    expect(list.parentElement).toHaveClass('h-[320px]')
    list.focus()
    expect(list).toHaveFocus()
  })

  it('keeps the desktop Current Session region present with a restrained zero-set state', () => {
    render(<CurrentSessionRegion rows={[]} />)

    expect(screen.getByRole('heading', { name: 'Set log' })).toBeInTheDocument()
    expect(screen.getByText(/No sets yet/)).toBeInTheDocument()
    expect(screen.queryByRole('list')).toBeNull()
  })

  it('renders a coherent first-set factual summary', () => {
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

    render(<CurrentSessionRegion rows={getCurrentSessionLogRows(state)} />)

    expect(screen.getByRole('listitem', { name: 'Set 1' })).toBeInTheDocument()
    expect(screen.getByText('00:01')).toBeInTheDocument()
    expect(screen.getByText('Rest target')).toBeInTheDocument()
    expect(screen.getByText('00:10')).toBeInTheDocument()
  })

  it('exposes one direct undo control for only the newest set', () => {
    const rows = getCurrentSessionLogRows(buildTwoSetRestingState())
    const onUndoRequested = vi.fn()

    render(
      <CurrentSessionRegion onUndoRequested={onUndoRequested} rows={rows} />,
    )

    const undo = screen.getByRole('button', {
      name: 'Undo Set 2 completion',
    })
    expect(undo).toHaveAttribute('title', 'Undo Set 2 completion')
    expect(undo).toHaveAttribute('data-variant', 'standard')
    expect(
      undo.compareDocumentPosition(
        screen.getByRole('list', { name: 'Completed sets, scrollable' }),
      ) & 4,
    ).toBeTruthy()
    expect(
      screen.queryByRole('button', { name: 'Undo Set 1 completion' }),
    ).toBeNull()

    fireEvent.click(undo)

    expect(onUndoRequested).toHaveBeenCalledWith('set-two')
    expect(screen.queryByRole('menu')).toBeNull()
  })

  it('does not expose undo without its safe action owner', () => {
    const rows = getCurrentSessionLogRows(buildTwoSetRestingState())

    render(<CurrentSessionRegion rows={rows} />)

    expect(screen.queryByRole('button', { name: /undo set/i })).toBeNull()
  })
})
