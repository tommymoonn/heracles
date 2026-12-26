import { deleteSavedSession } from '../records/recordsData'
import { SavedSessions } from '../records/savedSessions.svelte'
import { preferences } from '../settings/preferences.svelte'
import {
  openWorkoutRuntime,
  type WorkoutRuntime,
} from '../workout/runtime/workoutRuntime.svelte'
import { importBackup } from './backupImport'
import { restoreBackup } from './backupRestore'

/**
 * Everything in the app that writes workout data, in one place: restoring a
 * backup replaces all of it, so every other writer has to stop first.
 */
export class LocalData {
  /** Null until it has been read, and again once a restore begins. */
  runtime = $state.raw<WorkoutRuntime | null>(null)
  failed = $state(false)
  /** A restore is replacing everything. It ends with a reload. */
  replacing = $state(false)

  readonly sessions = new SavedSessions()

  #opening: Promise<WorkoutRuntime> | null = null
  readonly #writes = new Set<Promise<unknown>>()

  async open() {
    const opening = openWorkoutRuntime({
      restAlert: preferences.restAlert,
      onsaved: (session) => this.sessions.add(session),
    })
    this.#opening = opening
    try {
      const runtime = await opening
      // Closed, or a restore began, in the meantime.
      if (this.#opening !== opening) return
      this.runtime = runtime
      this.failed = false
      // Read before Records is opened, so that it can draw at once.
      this.sessions.load().catch(() => {
        // Records reads them itself and reports a failure there.
      })
    } catch {
      this.failed = this.#opening === opening
    }
  }

  /** Resolves once nothing writes any more. */
  async close() {
    const opening = this.#opening
    this.#opening = null
    this.runtime = null
    const runtime = await opening?.catch(() => null)
    await Promise.all([runtime?.dispose(), Promise.allSettled(this.#writes)])
  }

  async importBackup() {
    const result = await this.#write(importBackup)
    if (result) {
      this.sessions.load().catch(() => {
        // Records reads them itself and reports a failure there.
      })
    }
    return result
  }

  deleteSession(sessionId: string) {
    return this.#write(async () => {
      await deleteSavedSession(sessionId)
      this.sessions.remove(sessionId)
    })
  }

  /** Null when the user did not go through with it. */
  restoreBackup() {
    return restoreBackup(() => {
      this.replacing = true
      return this.close()
    })
  }

  async #write<T>(operation: () => Promise<T>) {
    if (this.replacing) throw new Error('A restore is replacing the data')
    const write = operation()
    this.#writes.add(write)
    try {
      return await write
    } finally {
      this.#writes.delete(write)
    }
  }
}
