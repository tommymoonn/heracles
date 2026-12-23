import type { CompletedWorkoutState } from '../workout'
import type { RecordsSessionLoader } from './recordsData'

/**
 * The saved sessions as last read, so Records can draw them on its first
 * frame instead of a loading state. Storage stays the authority: Records
 * still reads it on every visit, and the result replaces what is kept here.
 */
export class RecordsCache {
  private sessions: readonly CompletedWorkoutState[] | null = null
  private version = 0

  constructor(private readonly loader: RecordsSessionLoader) {}

  /** Null until the first read. */
  peek() {
    return this.sessions
  }

  find(sessionId: string) {
    return this.sessions?.find(({ session }) => session.id === sessionId)
  }

  load: RecordsSessionLoader = async () => {
    const version = ++this.version
    const sessions = await this.loader()
    // A later read or a change made meanwhile is newer than this result.
    if (version === this.version) this.sessions = sessions
    return sessions
  }

  add(completed: CompletedWorkoutState) {
    if (!this.sessions) return
    this.version++
    this.sessions = [
      ...this.sessions.filter(
        ({ session }) => session.id !== completed.session.id,
      ),
      completed,
    ]
  }

  remove(sessionId: string) {
    if (!this.sessions) return
    this.version++
    this.sessions = this.sessions.filter(
      ({ session }) => session.id !== sessionId,
    )
  }
}
