import { WorkoutStorage } from '../../storage/workoutStorage'
import type { CompletedWorkoutState } from '../workout'

export type RecordsSessionLoader = () => Promise<
  readonly CompletedWorkoutState[]
>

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
