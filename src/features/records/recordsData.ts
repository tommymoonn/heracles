import { withWorkoutStorage } from '../../storage/workoutStorage'

export function loadSavedSessions() {
  return withWorkoutStorage((storage) => storage.listCompletedSessions())
}

export function loadSavedSession(sessionId: string) {
  return withWorkoutStorage((storage) =>
    storage.loadCompletedSession(sessionId),
  )
}

export function deleteSavedSession(sessionId: string) {
  return withWorkoutStorage((storage) =>
    storage.deleteCompletedSession(sessionId),
  )
}
