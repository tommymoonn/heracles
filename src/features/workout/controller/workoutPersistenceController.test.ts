import { expect, it } from 'vitest'
import { WorkoutPersistenceController } from './workoutPersistenceController'

it('keeps a workout that could not be saved, so that saving can be tried again', async () => {
  let full = true
  const saved: string[] = []
  const controller = new WorkoutPersistenceController({
    loadActiveWorkout: async () => null,
    saveActiveWorkout: async () => undefined,
    clearActiveWorkout: async () => undefined,
    saveCompletedSessionAndClearActiveWorkout: async ({ session }) => {
      if (full) throw new Error('No space left')
      saved.push(session.id)
    },
    close: () => undefined,
  })
  await controller.initialize()
  await controller.dispatch({
    type: 'workoutStarted',
    atMs: 0,
    sessionId: 'workout',
  })
  await controller.dispatch({ type: 'finishRequested', atMs: 60_000 })

  await expect(controller.dispatch({ type: 'sessionSaved' })).rejects.toThrow()
  full = false
  await controller.dispatch({ type: 'sessionSaved' })
  await controller.dispose()
  expect(saved).toEqual(['workout'])
})
