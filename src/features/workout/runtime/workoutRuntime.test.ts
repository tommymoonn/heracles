import { expect, it, vi } from 'vitest'
import * as storage from '../../../storage/workoutStorage'
import { initialWorkoutState } from '../model/workoutState'
import { WorkoutRuntime } from './workoutRuntime.svelte'

vi.mock('../../../storage/workoutStorage')

it('keeps a workout that could not be saved, so that saving can be tried again', async () => {
  const saved: string[] = []
  const runtime = new WorkoutRuntime(initialWorkoutState, {
    restAlert: { soundEnabled: false, repeatEnabled: false },
    onsaved: ({ session }) => saved.push(session.id),
  })
  await runtime.dispatch({
    type: 'workoutStarted',
    atMs: 0,
    sessionId: 'workout',
  })
  await runtime.dispatch({ type: 'finishRequested', atMs: 60_000 })

  vi.mocked(storage.saveCompletedWorkout).mockRejectedValueOnce(
    new Error('No space left'),
  )
  await expect(runtime.dispatch({ type: 'sessionSaved' })).rejects.toThrow()
  expect(saved).toEqual([])
  await runtime.dispatch({ type: 'sessionSaved' })
  await runtime.dispose()
  expect(saved).toEqual(['workout'])
})
