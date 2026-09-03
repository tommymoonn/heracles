import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { initialWorkoutState } from '../features/workout/model/workoutState'
import { App } from './App'

describe('App', () => {
  it('renders the Heracles shell with the Timer destination', async () => {
    render(
      <App
        controllerFactory={async () => ({
          getState: () => initialWorkoutState,
          dispatch: vi.fn(async () => initialWorkoutState),
          dispose: vi.fn(async () => undefined),
        })}
      />,
    )

    expect(screen.getByText('Heracles')).toBeInTheDocument()
    expect(
      await screen.findByRole('button', { name: 'Start workout' }),
    ).toBeInTheDocument()
  })
})
