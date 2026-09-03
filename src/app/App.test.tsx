import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { initialWorkoutState } from '../features/workout/model/workoutState'
import { WorkoutRuntime } from '../features/workout/runtime/workoutRuntime'
import { App } from './App'

function idleRuntime() {
  return new WorkoutRuntime({
    getState: () => initialWorkoutState,
    dispatch: vi.fn(async () => initialWorkoutState),
    dispose: vi.fn(async () => undefined),
  })
}

describe('App', () => {
  it('renders the Heracles shell with the Timer destination', async () => {
    const runtime = idleRuntime()
    render(<App runtimeFactory={async () => runtime} />)

    expect(screen.getByText('Heracles')).toBeInTheDocument()
    expect(
      await screen.findByRole('button', { name: 'Start workout' }),
    ).toBeInTheDocument()
  })

  it('owns runtime disposal at the app boundary rather than the Timer presentation', async () => {
    const runtime = idleRuntime()
    const dispose = vi.spyOn(runtime, 'dispose')
    const view = render(<App runtimeFactory={async () => runtime} />)

    await screen.findByRole('button', { name: 'Start workout' })
    view.unmount()

    expect(dispose).toHaveBeenCalledTimes(1)
  })
})
