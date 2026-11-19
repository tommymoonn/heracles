import { render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import {
  initialWorkoutState,
  transitionWorkout,
  type WorkoutEvent,
  type WorkoutState,
} from '../model/workoutState'
import {
  WorkoutRuntime,
  type WorkoutRuntimeController,
} from '../runtime/workoutRuntime'
import { WorkoutTimer } from './WorkoutTimer'

function createController(
  initialState: WorkoutState,
): WorkoutRuntimeController {
  let state = initialState
  return {
    getState: () => state,
    dispatch: vi.fn(async (event: WorkoutEvent) => {
      state = transitionWorkout(state, event)
      return state
    }),
    dispose: vi.fn(async () => undefined),
  }
}

function startedWorkout() {
  return transitionWorkout(initialWorkoutState, {
    type: 'workoutStarted',
    atMs: 1_000,
    sessionId: 'session-semantics',
  })
}

function restingWorkout(targetMs = 30_000) {
  return transitionWorkout(startedWorkout(), {
    type: 'setCompleted',
    atMs: 2_000,
    setId: 'set-1',
    restTargetMs: targetMs,
  })
}

function renderState(state: WorkoutState, nowMs: number) {
  const runtime = new WorkoutRuntime(createController(state), {
    now: () => nowMs,
  })
  render(<WorkoutTimer now={() => nowMs} runtime={runtime} />)
  return runtime
}

describe('WorkoutTimer settled semantics', () => {
  it('uses one canonical active-set context label', () => {
    renderState(startedWorkout(), 5_000)

    expect(screen.getByText(/^set 1$/i)).toBeInTheDocument()
    expect(screen.getAllByText(/set 1/i)).toHaveLength(1)
    expect(screen.getByRole('heading', { name: '00:04' })).toBeInTheDocument()
    expect(
      within(screen.getByRole('group', { name: 'Session summary' })).getByText(
        '00:04',
      ),
    ).toBeInTheDocument()
    for (const name of ['Complete set', 'Pause workout', 'Finish workout']) {
      expect(screen.getByRole('button', { name })).toBeEnabled()
    }
  })

  it('derives paused active-set context from the previous live state', () => {
    const paused = transitionWorkout(startedWorkout(), {
      type: 'workoutPaused',
      atMs: 5_000,
    })

    renderState(paused, 10_000)

    expect(screen.getByText(/^set 1$/i)).toBeInTheDocument()
    expect(screen.getByText('Resume when ready')).toBeInTheDocument()
    expect(
      within(screen.getByRole('group', { name: 'Session summary' })).getByText(
        '00:04',
      ),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Resume workout' })).toBeEnabled()
  })

  it('keeps rest ownership when paused instead of advancing the set context', () => {
    const paused = transitionWorkout(restingWorkout(), {
      type: 'workoutPaused',
      atMs: 7_000,
    })

    renderState(paused, 12_000)

    expect(screen.getByText(/^rest · set 1$/i)).toBeInTheDocument()
    expect(screen.queryByText(/set 2/i)).toBeNull()
    expect(screen.getByText('Resume when ready')).toBeInTheDocument()
    expect(
      within(screen.getByRole('group', { name: 'Session summary' })).getByText(
        '00:30',
      ),
    ).toBeInTheDocument()
    expect(
      within(screen.getByRole('group', { name: 'Session summary' })).getByText(
        '00:06',
      ),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Resume workout' })).toBeEnabled()
    expect(
      within(screen.getByRole('region', { name: 'Workout timer' })).queryByText(
        /rest interval/i,
      ),
    ).toBeNull()
  })

  it('uses explicit Rest target copy in the live rest state', () => {
    renderState(restingWorkout(), 7_000)

    expect(
      within(screen.getByRole('group', { name: 'Session summary' })).getByText(
        '00:30',
      ),
    ).toBeInTheDocument()
    expect(screen.getAllByText(/^rest · set 1$/i)).toHaveLength(1)
    expect(screen.getByRole('heading', { name: '00:25' })).toBeInTheDocument()
    expect(
      within(screen.getByRole('group', { name: 'Session summary' })).getByText(
        '00:06',
      ),
    ).toBeInTheDocument()
    for (const name of [
      'Complete next set',
      'Pause workout',
      'Finish workout',
      '−10s',
      '+10s',
    ]) {
      expect(screen.getByRole('button', { name })).toBeEnabled()
    }
  })

  it.each([
    [0, '00:00'],
    [999, '00:00'],
    [59_999, '00:59'],
    [60_000, '01:00'],
    [3_599_999, '59:59'],
    [3_600_000, '01:00:00'],
    [3_661_999, '01:01:01'],
  ])('preserves elapsed formatting at %i ms', (elapsedMs, expected) => {
    renderState(startedWorkout(), 1_000 + elapsedMs)

    expect(
      within(screen.getByRole('group', { name: 'Session summary' })).getByText(
        expected,
      ),
    ).toBeInTheDocument()
  })

  it.each([
    ['active', startedWorkout()],
    ['rest', restingWorkout()],
    [
      'paused active',
      transitionWorkout(startedWorkout(), {
        type: 'workoutPaused',
        atMs: 5_000,
      }),
    ],
  ])(
    'keeps Current Session semantics present during %s state',
    (_label, state) => {
      const runtime = new WorkoutRuntime(createController(state), {
        now: () => 7_000,
      })
      const { unmount } = render(
        <WorkoutTimer now={() => 7_000} runtime={runtime} />,
      )

      expect(
        screen.getByRole('heading', { name: 'Set log' }),
      ).toBeInTheDocument()

      unmount()
    },
  )

  it('communicates overtime through the negative timer without a duplicate state heading', () => {
    const overtime = transitionWorkout(restingWorkout(), {
      type: 'restTargetReached',
      atMs: 32_000,
    })

    renderState(overtime, 37_000)

    expect(screen.getByText(/^rest · set 1$/i)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '+00:05' })).toBeInTheDocument()
    expect(
      within(screen.getByRole('group', { name: 'Session summary' })).getByText(
        '00:30',
      ),
    ).toBeInTheDocument()
    expect(
      within(screen.getByRole('group', { name: 'Session summary' })).getByText(
        '00:36',
      ),
    ).toBeInTheDocument()
    for (const name of [
      'Complete next set',
      'Pause workout',
      'Finish workout',
    ]) {
      expect(screen.getByRole('button', { name })).toBeEnabled()
    }
    expect(screen.queryByText(/^overtime$/i)).toBeNull()
    expect(screen.getByText('Over target')).toBeInTheDocument()
  })

  it('does not expose Discard before its safe owning flow exists', () => {
    renderState(startedWorkout(), 5_000)

    expect(screen.queryByRole('button', { name: 'Discard workout' })).toBeNull()
  })
})
