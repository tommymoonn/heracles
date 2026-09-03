import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'

import { Button, IconButton } from '../../../shared/ui'
import { createStableId } from '../../../shared/lib/stableId'
import { type WorkoutEvent, type WorkoutState } from '../model/workoutState'
import type { WorkoutRuntimeContract } from '../runtime/workoutRuntime'
import { getActiveDurationMs, getRestTiming } from '../model/workoutTiming'
import './WorkoutTimer.css'

const DEFAULT_REST_TARGET_MS = 90_000
const DISPLAY_TICK_MS = 1_000
const REST_ADJUSTMENT_MS = 10_000

export type WorkoutTimerProps = Readonly<{
  runtime: WorkoutRuntimeContract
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
  runtime,
  createId = createStableId,
  now = Date.now,
  restTargetMs = DEFAULT_REST_TARGET_MS,
}: WorkoutTimerProps) {
  const mountedRef = useRef(true)
  const pendingRef = useRef(false)
  const subscribe = useCallback(
    (listener: () => void) => runtime.subscribe(() => listener()),
    [runtime],
  )
  const getSnapshot = useCallback(() => runtime.getState(), [runtime])
  const state = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
  const [renderNowMs, setRenderNowMs] = useState(() => now())
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [overflowOpen, setOverflowOpen] = useState(false)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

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
      if (pendingRef.current) {
        return
      }

      pendingRef.current = true
      setPending(true)
      setError(null)
      setOverflowOpen(false)

      try {
        await runtime.dispatch(event)
        if (mountedRef.current) {
          setRenderNowMs(now())
        }
      } catch {
        if (mountedRef.current) {
          setError('Unable to update workout. Try again.')
        }
      } finally {
        pendingRef.current = false
        if (mountedRef.current) {
          setPending(false)
        }
      }
    },
    [now, runtime],
  )

  const elapsed = formatElapsed(getActiveDurationMs(state, renderNowMs))
  const restTiming = getRestTiming(state, renderNowMs)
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
          {restTiming ? (
            <p className="timer-surface__rest-frozen">
              Rest {formatElapsed(restTiming.elapsedMs)} · Target{' '}
              {formatElapsed(restTiming.targetMs)}
            </p>
          ) : null}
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
            onClick={() => {
              runtime.primeRestAlert()
              void dispatch({
                type: 'setCompleted',
                atMs: now(),
                setId: createId(),
                restTargetMs,
              })
            }}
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

  if (
    (state.status !== 'resting' && state.status !== 'resting-overtime') ||
    !restTiming
  ) {
    return null
  }

  const currentSet = state.session.sets[state.session.sets.length - 1]
  if (!currentSet) {
    return null
  }

  const overtime = state.status === 'resting-overtime'
  const restDisplay = overtime
    ? `-${formatElapsed(restTiming.overtimeMs)}`
    : formatElapsed(Math.max(0, restTiming.remainingMs))

  return (
    <section
      aria-labelledby="timer-rest-title"
      className={`timer-surface timer-surface--rest${overtime ? ' timer-surface--overtime' : ''}`}
    >
      <div className="timer-surface__topline">
        <p className="timer-surface__eyebrow">
          {overtime ? 'Overtime' : 'Resting'}
        </p>
        <div className="timer-surface__top-actions">
          {overtime && runtime.isRestAlertDismissible() ? (
            <IconButton
              label="Dismiss rest alert"
              onClick={() => runtime.dismissRestAlert(currentSet.id)}
            >
              ×
            </IconButton>
          ) : null}
          {overflow}
        </div>
      </div>

      <div className="timer-surface__state timer-rest-state">
        <p className="timer-rest-state__context">
          Rest · Set {currentSet.setNumber}
        </p>
        <h1 className="timer-rest-state__timer" id="timer-rest-title">
          {restDisplay}
        </h1>
        <p className="timer-rest-state__target">
          Target {formatElapsed(restTiming.targetMs)}
        </p>
        <p className="timer-surface__elapsed">Workout {elapsed}</p>
      </div>

      <div className="timer-surface__actions timer-rest-actions">
        <div
          aria-label="Adjust rest target"
          className="timer-rest-actions__adjustments"
          role="group"
        >
          <Button
            disabled={pending || restTiming.targetMs === 0}
            onClick={() =>
              void dispatch({
                type: 'restTargetAdjusted',
                atMs: now(),
                deltaMs: -REST_ADJUSTMENT_MS,
              })
            }
          >
            −10s
          </Button>
          <Button
            disabled={pending}
            onClick={() =>
              void dispatch({
                type: 'restTargetAdjusted',
                atMs: now(),
                deltaMs: REST_ADJUSTMENT_MS,
              })
            }
          >
            +10s
          </Button>
        </div>

        <Button
          disabled={pending}
          fullWidth
          onClick={() => {
            runtime.primeRestAlert()
            void dispatch({
              type: 'setCompleted',
              atMs: now(),
              setId: createId(),
              restTargetMs,
            })
          }}
          variant="primary"
        >
          Complete next set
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
