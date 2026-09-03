import { useCallback, useEffect, useRef, useState } from 'react'

import { Button, IconButton } from '../../../shared/ui'
import { createStableId } from '../../../shared/lib/stableId'
import { openWorkoutPersistenceController } from '../controller/workoutPersistenceController'
import { type WorkoutEvent, type WorkoutState } from '../model/workoutState'
import { getActiveDurationMs } from '../model/workoutTiming'

import './WorkoutTimer.css'

const DEFAULT_REST_TARGET_MS = 90_000
const DISPLAY_TICK_MS = 1_000

export type WorkoutTimerController = Readonly<{
  getState: () => WorkoutState
  dispatch: (event: WorkoutEvent) => Promise<WorkoutState>
  dispose: () => Promise<void>
}>

export type WorkoutTimerProps = Readonly<{
  controllerFactory?: () => Promise<WorkoutTimerController>
  createId?: () => string
  now?: () => number
  restTargetMs?: number
}>

function formatElapsed(ms: number) {
  const totalSeconds = Math.max(0, Math.floor(ms / 1_000))
  const hours = Math.floor(totalSeconds / 3_600)
  const minutes = Math.floor((totalSeconds % 3_600) / 60)
  const seconds = totalSeconds % 60

  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
  }

  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

function getSessionSetCount(state: WorkoutState) {
  switch (state.status) {
    case 'idle':
      return 0
    case 'paused':
      return state.previous.session.sets.length
    case 'active-set':
    case 'resting':
    case 'resting-overtime':
    case 'finishing':
    case 'completed':
      return state.session.sets.length
  }
}

function isLiveState(state: WorkoutState) {
  return (
    state.status === 'active-set' ||
    state.status === 'resting' ||
    state.status === 'resting-overtime'
  )
}

export function WorkoutTimer({
  controllerFactory = openWorkoutPersistenceController,
  createId = createStableId,
  now = Date.now,
  restTargetMs = DEFAULT_REST_TARGET_MS,
}: WorkoutTimerProps) {
  const controllerRef = useRef<WorkoutTimerController | null>(null)
  const mountedRef = useRef(true)
  const pendingRef = useRef(false)
  const [loadAttempt, setLoadAttempt] = useState(0)
  const [state, setState] = useState<WorkoutState | null>(null)
  const [renderNowMs, setRenderNowMs] = useState(() => now())
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [overflowOpen, setOverflowOpen] = useState(false)

  useEffect(() => {
    mountedRef.current = true
    let active = true
    let resolvedController: WorkoutTimerController | null = null

    void controllerFactory()
      .then((controller) => {
        if (!active) {
          void controller.dispose()
          return
        }

        resolvedController = controller
        controllerRef.current = controller
        setState(controller.getState())
        setRenderNowMs(now())
      })
      .catch(() => {
        if (active) {
          setError('Unable to load the active workout. Try again.')
        }
      })

    return () => {
      active = false
      mountedRef.current = false
      if (controllerRef.current === resolvedController) {
        controllerRef.current = null
      }
      if (resolvedController) {
        void resolvedController.dispose()
      }
    }
  }, [controllerFactory, loadAttempt, now])

  useEffect(() => {
    if (!state || !isLiveState(state)) {
      return
    }

    const handle = globalThis.setInterval(() => {
      setRenderNowMs(now())
    }, DISPLAY_TICK_MS)

    return () => globalThis.clearInterval(handle)
  }, [now, state])

  const dispatch = useCallback(
    async (event: WorkoutEvent) => {
      const controller = controllerRef.current
      if (!controller || pendingRef.current) {
        return
      }

      pendingRef.current = true
      setPending(true)
      setError(null)
      setOverflowOpen(false)

      try {
        const nextState = await controller.dispatch(event)
        if (mountedRef.current && controllerRef.current === controller) {
          setState(nextState)
          setRenderNowMs(now())
        }
      } catch {
        if (mountedRef.current && controllerRef.current === controller) {
          setError('Unable to update workout. Try again.')
        }
      } finally {
        pendingRef.current = false
        if (mountedRef.current && controllerRef.current === controller) {
          setPending(false)
        }
      }
    },
    [now],
  )

  if (state === null) {
    return (
      <section
        aria-labelledby="timer-loading-title"
        className="timer-surface timer-surface--loading"
      >
        <p className="timer-surface__eyebrow">Timer</p>
        <h1 id="timer-loading-title">
          {error ? 'Timer unavailable' : 'Loading timer'}
        </h1>
        {error ? (
          <>
            <p className="timer-surface__message" role="alert">
              {error}
            </p>
            <Button
              onClick={() => {
                setState(null)
                setError(null)
                setLoadAttempt((attempt) => attempt + 1)
              }}
            >
              Retry
            </Button>
          </>
        ) : (
          <p className="timer-surface__message">
            Checking for an active workout.
          </p>
        )}
      </section>
    )
  }

  const elapsed = formatElapsed(getActiveDurationMs(state, renderNowMs))
  const setCount = getSessionSetCount(state)
  const upcomingSetNumber = setCount + 1

  const overflow = state.status !== 'idle' && state.status !== 'completed' && (
    <div className="timer-overflow">
      <IconButton
        aria-expanded={overflowOpen}
        aria-controls={overflowOpen ? 'timer-overflow-panel' : undefined}
        label="More workout actions"
        onClick={() => setOverflowOpen((open) => !open)}
      >
        ⋯
      </IconButton>
      {overflowOpen ? (
        <div
          aria-label="Workout actions"
          className="timer-overflow__menu"
          id="timer-overflow-panel"
        >
          <button
            className="timer-overflow__item"
            disabled={pending}
            onClick={() => void dispatch({ type: 'workoutDiscarded' })}
            type="button"
          >
            Discard workout
          </button>
        </div>
      ) : null}
    </div>
  )

  if (state.status === 'idle' || state.status === 'completed') {
    return (
      <section
        aria-labelledby="timer-idle-title"
        className="timer-surface timer-surface--idle"
      >
        <div className="timer-surface__state">
          <p className="timer-surface__eyebrow">Timer</p>
          <h1 id="timer-idle-title">Ready</h1>
          <p className="timer-surface__message">No active workout.</p>
        </div>
        <div className="timer-surface__actions">
          <Button
            disabled={pending}
            fullWidth
            onClick={() =>
              void dispatch({
                type: 'workoutStarted',
                atMs: now(),
                sessionId: createId(),
              })
            }
            variant="primary"
          >
            Start workout
          </Button>
        </div>
        {error ? (
          <p className="timer-surface__error" role="alert">
            {error}
          </p>
        ) : null}
      </section>
    )
  }

  if (state.status === 'paused') {
    const pausedSetNumber = state.previous.session.sets.length + 1
    return (
      <section
        aria-labelledby="timer-paused-title"
        className="timer-surface timer-surface--paused"
      >
        <div className="timer-surface__topline">
          <p className="timer-surface__eyebrow">
            Paused · Set {pausedSetNumber}
          </p>
          {overflow}
        </div>
        <div className="timer-surface__state">
          <h1 id="timer-paused-title">Paused</h1>
          <p className="timer-surface__elapsed">Workout {elapsed}</p>
          <p className="timer-surface__message">Workout timing is frozen.</p>
        </div>
        <div className="timer-surface__actions">
          <Button
            disabled={pending}
            fullWidth
            onClick={() =>
              void dispatch({ type: 'workoutResumed', atMs: now() })
            }
            variant="primary"
          >
            Resume workout
          </Button>
        </div>
        {error ? (
          <p className="timer-surface__error" role="alert">
            {error}
          </p>
        ) : null}
      </section>
    )
  }

  if (state.status === 'active-set') {
    return (
      <section
        aria-labelledby="timer-active-title"
        className="timer-surface timer-surface--active"
      >
        <div className="timer-surface__topline">
          <p className="timer-surface__eyebrow">Set {upcomingSetNumber}</p>
          {overflow}
        </div>
        <div className="timer-surface__state">
          <h1 id="timer-active-title">Ready</h1>
          <p className="timer-surface__elapsed">Workout {elapsed}</p>
        </div>
        <div className="timer-surface__actions">
          <Button
            disabled={pending}
            fullWidth
            onClick={() =>
              void dispatch({
                type: 'setCompleted',
                atMs: now(),
                setId: createId(),
                restTargetMs,
              })
            }
            variant="primary"
          >
            Complete set
          </Button>
          <div className="timer-surface__secondary-actions">
            <Button
              disabled={pending}
              onClick={() =>
                void dispatch({ type: 'workoutPaused', atMs: now() })
              }
            >
              Pause workout
            </Button>
            <Button
              disabled={pending}
              onClick={() =>
                void dispatch({ type: 'finishRequested', atMs: now() })
              }
            >
              Finish workout
            </Button>
          </div>
        </div>
        {error ? (
          <p className="timer-surface__error" role="alert">
            {error}
          </p>
        ) : null}
      </section>
    )
  }

  if (state.status === 'finishing') {
    return (
      <section
        aria-labelledby="timer-finishing-title"
        className="timer-surface timer-surface--handoff"
      >
        <div className="timer-surface__topline">
          <p className="timer-surface__eyebrow">Finishing</p>
          {overflow}
        </div>
        <div className="timer-surface__state">
          <h1 id="timer-finishing-title">Finish workout</h1>
          <p className="timer-surface__elapsed">Workout {elapsed}</p>
        </div>
        <div className="timer-surface__actions">
          <Button
            disabled={pending}
            fullWidth
            onClick={() =>
              void dispatch({ type: 'finishCancelled', atMs: now() })
            }
          >
            Continue workout
          </Button>
        </div>
        {error ? (
          <p className="timer-surface__error" role="alert">
            {error}
          </p>
        ) : null}
      </section>
    )
  }

  return (
    <section
      aria-labelledby="timer-rest-title"
      className="timer-surface timer-surface--handoff"
    >
      <div className="timer-surface__topline">
        <p className="timer-surface__eyebrow">
          {state.status === 'resting-overtime' ? 'Rest overtime' : 'Resting'}
        </p>
        {overflow}
      </div>
      <div className="timer-surface__state">
        <h1 id="timer-rest-title">Rest</h1>
        <p className="timer-surface__elapsed">Workout {elapsed}</p>
      </div>
      <div className="timer-surface__actions">
        <div className="timer-surface__secondary-actions">
          <Button
            disabled={pending}
            onClick={() =>
              void dispatch({ type: 'workoutPaused', atMs: now() })
            }
          >
            Pause workout
          </Button>
          <Button
            disabled={pending}
            onClick={() =>
              void dispatch({ type: 'finishRequested', atMs: now() })
            }
          >
            Finish workout
          </Button>
        </div>
      </div>
      {error ? (
        <p className="timer-surface__error" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  )
}
