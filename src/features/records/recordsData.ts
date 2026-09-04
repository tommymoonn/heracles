import { WorkoutStorage } from '../../storage/workoutStorage'
import type { CompletedWorkoutState } from '../workout'

export type RecordsSessionLoader = () => Promise<
  readonly CompletedWorkoutState[]
>

export type SavedSessionLoader = (
  sessionId: string,
) => Promise<CompletedWorkoutState | null>

export type SavedSessionDeleter = (sessionId: string) => Promise<void>

export async function loadCompletedRecordsSessions(): Promise<
  readonly CompletedWorkoutState[]
> {
  const storage = await WorkoutStorage.open()

  try {
    return await storage.listCompletedSessions()
  } finally {
    storage.close()
  }
}

export async function loadSavedRecordsSession(
  sessionId: string,
): Promise<CompletedWorkoutState | null> {
  const storage = await WorkoutStorage.open()

  try {
    return await storage.loadCompletedSession(sessionId)
  } finally {
    storage.close()
  }
}

export async function deleteSavedRecordsSession(sessionId: string) {
  const storage = await WorkoutStorage.open()

  try {
    await storage.deleteCompletedSession(sessionId)
  } finally {
    storage.close()
  }
}
