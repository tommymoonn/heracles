export type IdleWorkoutState = Readonly<{
  status: 'idle'
}>

export type ActiveSetWorkoutState = Readonly<{
  status: 'active-set'
  completedSetCount: number
}>

export type RestingWorkoutState = Readonly<{
  status: 'resting'
  completedSetCount: number
}>

export type RestingOvertimeWorkoutState = Readonly<{
  status: 'resting-overtime'
  completedSetCount: number
}>

export type LiveWorkoutState =
  ActiveSetWorkoutState | RestingWorkoutState | RestingOvertimeWorkoutState

export type PausedWorkoutState = Readonly<{
  status: 'paused'
  previous: LiveWorkoutState
}>

export type FinishingWorkoutState = Readonly<{
  status: 'finishing'
  previous: LiveWorkoutState
}>

export type CompletedWorkoutState = Readonly<{
  status: 'completed'
  completedSetCount: number
}>

export type WorkoutState =
  | IdleWorkoutState
  | LiveWorkoutState
  | PausedWorkoutState
  | FinishingWorkoutState
  | CompletedWorkoutState

export type WorkoutEvent =
  | Readonly<{ type: 'workoutStarted' }>
  | Readonly<{ type: 'setCompleted' }>
  | Readonly<{ type: 'restTargetReached' }>
  | Readonly<{ type: 'workoutPaused' }>
  | Readonly<{ type: 'workoutResumed' }>
  | Readonly<{ type: 'finishRequested' }>
  | Readonly<{ type: 'finishCancelled' }>
  | Readonly<{ type: 'sessionSaved' }>
  | Readonly<{ type: 'workoutDiscarded' }>

export const initialWorkoutState: IdleWorkoutState = { status: 'idle' }

function isLiveWorkoutState(state: WorkoutState): state is LiveWorkoutState {
  return (
    state.status === 'active-set' ||
    state.status === 'resting' ||
    state.status === 'resting-overtime'
  )
}

export function transitionWorkout(
  state: WorkoutState,
  event: WorkoutEvent,
): WorkoutState {
  switch (event.type) {
    case 'workoutStarted':
      if (state.status !== 'idle') {
        return state
      }

      return { status: 'active-set', completedSetCount: 0 }

    case 'setCompleted':
      if (!isLiveWorkoutState(state)) {
        return state
      }

      return {
        status: 'resting',
        completedSetCount: state.completedSetCount + 1,
      }

    case 'restTargetReached':
      if (state.status !== 'resting') {
        return state
      }

      return {
        status: 'resting-overtime',
        completedSetCount: state.completedSetCount,
      }

    case 'workoutPaused':
      if (!isLiveWorkoutState(state)) {
        return state
      }

      return { status: 'paused', previous: state }

    case 'workoutResumed':
      if (state.status !== 'paused') {
        return state
      }

      return state.previous

    case 'finishRequested':
      if (!isLiveWorkoutState(state)) {
        return state
      }

      return { status: 'finishing', previous: state }

    case 'finishCancelled':
      if (state.status !== 'finishing') {
        return state
      }

      return state.previous

    case 'sessionSaved':
      if (state.status !== 'finishing') {
        return state
      }

      return {
        status: 'completed',
        completedSetCount: state.previous.completedSetCount,
      }

    case 'workoutDiscarded':
      if (state.status === 'idle' || state.status === 'completed') {
        return state
      }

      return initialWorkoutState
  }
}
