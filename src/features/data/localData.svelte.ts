import { deleteSession, mergeSessions } from '../../storage/workoutStorage'
import type { CompletedWorkoutState } from '../workout/model/workoutState'
import { SavedSessions } from '../records/savedSessions.svelte'
import { preferences } from '../settings/preferences.svelte'
import {
  openWorkoutRuntime,
  type WorkoutRuntime,
} from '../workout/runtime/workoutRuntime.svelte'
import { pickBackup, restoreBackup } from './backup'

const RESTORE_QUESTION = `Restore backup?

This replaces saved sessions and settings and discards any unfinished workout. This cannot be undone.`

/** Held by the one tab that runs the workout: two would overwrite each other. */
const WORKOUT_LOCK = 'heracles-workout'

/**
 * Everything in the app that writes workout data, in one place: restoring a
 * backup replaces all of it, so every other writer has to stop first.
 */
export class LocalData {
  /** Null until it has been read, and again once this tab gives it up. */
  runtime = $state.raw<WorkoutRuntime | null>(null)
  /** For the workout's turn in this tab, while another one has it. */
  waiting = $state(true)
  failed = $state(false)
  /** A restore is replacing everything. It ends with a reload, if it works. */
  replacing = $state(false)

  readonly sessions = new SavedSessions()

  /** Aborted when this tab gives the workout up, or no longer waits for it. */
  #turn = new AbortController()
  #closed: Promise<unknown> = Promise.resolve()
  readonly #writes = new Set<Promise<unknown>>()

  /** Waits for its turn, unless it takes the workout from the other tab. */
  open({ takeOver = false } = {}) {
    this.#giveUp()
    this.failed = false
    this.waiting = true
    const turn = new AbortController()
    this.#turn = turn
    this.#closed = navigator.locks
      .request(
        WORKOUT_LOCK,
        takeOver ? { steal: true } : { signal: turn.signal },
        () => this.#run(turn.signal),
      )
      .catch(() => {
        // Another tab took over: back in line.
        if (!turn.signal.aborted) this.open()
      })
  }

  /** Resolves once nothing writes any more. */
  async close() {
    this.#giveUp()
    await Promise.all([this.#closed, Promise.allSettled(this.#writes)])
  }

  #giveUp() {
    this.#turn.abort()
    this.runtime = null
  }

  /** The lock is held for as long as this takes. */
  async #run(turn: AbortSignal) {
    if (turn.aborted) return
    this.waiting = false
    let runtime: WorkoutRuntime
    try {
      runtime = await openWorkoutRuntime({
        restAlert: preferences.restAlert,
        onsaved: (session) => this.sessions.add(session),
      })
    } catch {
      this.failed = !turn.aborted
      return
    }
    if (!turn.aborted) {
      this.runtime = runtime
      // Read before Records is opened, so that it can draw at once.
      this.#refreshSessions()
      await new Promise((resolve) => turn.addEventListener('abort', resolve))
    }
    await runtime.dispose()
  }

  #refreshSessions() {
    this.sessions.load().catch(() => {
      // Records reads them itself and reports a failure there.
    })
  }

  /** Adds the sessions of a file. Null when the user picks none. */
  async importBackup() {
    const backup = await pickBackup()
    if (!backup) return null
    const result = await this.#write(() => mergeSessions(backup.sessions))
    this.#refreshSessions()
    return result
  }

  deleteSession(sessionId: string) {
    return this.#write(async () => {
      await deleteSession(sessionId)
      this.sessions.remove(sessionId)
    })
  }

  /** Puts back a session that was deleted. */
  undeleteSession(session: CompletedWorkoutState) {
    return this.#write(async () => {
      await mergeSessions([session])
      this.sessions.add(session)
    })
  }

  /** Replaces everything with a file. False when the user decides against. */
  async restoreBackup() {
    const backup = await pickBackup()
    if (!backup || !window.confirm(RESTORE_QUESTION)) return false
    this.replacing = true
    await this.close()
    // No other tab may go on with the workout this discards.
    try {
      await navigator.locks.request(WORKOUT_LOCK, { steal: true }, () =>
        restoreBackup(backup),
      )
    } catch (error) {
      // Everything is as it was, so the workout can go on.
      this.replacing = false
      this.open()
      throw error
    }
    return true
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
