import type {
  ActiveWorkoutState,
  CompletedWorkoutState,
  LiveWorkoutState,
  WorkoutSessionTiming,
  WorkoutSetTiming,
} from '../features/workout/model/workoutState'

/*
 * Reads workouts from storage and from backup files. It makes sure of the
 * types the app relies on, not that the times add up: a session that is a
 * little off is still worth showing.
 */

export function parseRecord(value: unknown) {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error('Expected an object')
  }
  return value as Record<string, unknown>
}

function parseId(value: unknown) {
  if (typeof value !== 'string' || !value) throw new Error('Expected an id')
  return value
}

function parseAmount(value: unknown) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new Error('Expected a number from 0')
  }
  return value
}

function parseSet(value: unknown): WorkoutSetTiming {
  const set = parseRecord(value)
  return {
    id: parseId(set.id),
    setNumber: parseAmount(set.setNumber),
    completedAtMs: parseAmount(set.completedAtMs),
    activeElapsedAtCompletionMs: parseAmount(set.activeElapsedAtCompletionMs),
    restTargetMs: parseAmount(set.restTargetMs),
    postSetIntervalMs:
      set.postSetIntervalMs === null
        ? null
        : parseAmount(set.postSetIntervalMs),
  }
}

function parseSession(value: unknown): WorkoutSessionTiming {
  const session = parseRecord(value)
  if (!Array.isArray(session.sets)) throw new Error('Expected a list of sets')
  return {
    id: parseId(session.id),
    startedAtMs: parseAmount(session.startedAtMs),
    accumulatedPauseMs: parseAmount(session.accumulatedPauseMs),
    liveEventFloorAtMs: parseAmount(session.liveEventFloorAtMs),
    sets: session.sets.map(parseSet),
  }
}

function parseLiveWorkout(value: unknown): LiveWorkoutState {
  const { status, session, rest } = parseRecord(value)
  if (status === 'active-set') {
    return { status, session: parseSession(session) }
  }
  if (status === 'resting' || status === 'resting-overtime') {
    const { startedAtMs, targetDurationMs } = parseRecord(rest)
    return {
      status,
      session: parseSession(session),
      rest: {
        startedAtMs: parseAmount(startedAtMs),
        targetDurationMs: parseAmount(targetDurationMs),
      },
    }
  }
  throw new Error('Expected a workout under way')
}

export function parseActiveWorkout(value: unknown): ActiveWorkoutState {
  const { status, previous, pausedAtMs, session, finishedAtMs } =
    parseRecord(value)
  if (status === 'paused') {
    return {
      status,
      previous: parseLiveWorkout(previous),
      pausedAtMs: parseAmount(pausedAtMs),
    }
  }
  if (status === 'finishing') {
    return {
      status,
      previous: parseLiveWorkout(previous),
      session: parseSession(session),
      finishedAtMs: parseAmount(finishedAtMs),
    }
  }
  return parseLiveWorkout(value)
}

export function parseCompletedWorkout(value: unknown): CompletedWorkoutState {
  const { status, session, finishedAtMs } = parseRecord(value)
  if (status !== 'completed') throw new Error('Expected a completed workout')
  return {
    status,
    session: parseSession(session),
    finishedAtMs: parseAmount(finishedAtMs),
  }
}
