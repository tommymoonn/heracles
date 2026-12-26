import type { CompletedWorkoutState } from '../workout/model/workoutState'
import { loadSavedSessions } from './recordsData'

/**
 * The saved sessions as last read, so Records can draw them on its first frame
 * instead of a loading state. Storage stays the authority: Records still reads
 * it on every visit, and the result replaces what is kept here.
 */
export class SavedSessions {
  /** Null until the first read. */
  all = $state.raw<readonly CompletedWorkoutState[] | null>(null)
  #version = 0

  find(sessionId: string) {
    return this.all?.find(({ session }) => session.id === sessionId)
  }

  async load() {
    const version = ++this.#version
    const sessions = await loadSavedSessions()
    // A later read or a change made meanwhile is newer than this result.
    if (version === this.#version) this.all = sessions
  }

  add(saved: CompletedWorkoutState) {
    this.#replace(saved.session.id, [saved])
  }

  remove(sessionId: string) {
    this.#replace(sessionId, [])
  }

  #replace(sessionId: string, by: readonly CompletedWorkoutState[]) {
    if (!this.all) return
    this.#version++
    this.all = [
      ...this.all.filter(({ session }) => session.id !== sessionId),
      ...by,
    ]
  }
}
