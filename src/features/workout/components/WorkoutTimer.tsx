import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react'

import { BlockingConfirmation, Button } from '../../../shared/ui'
import { formatDuration } from '../../../shared/lib/duration'
import { createStableId } from '../../../shared/lib/stableId'
import {
  type LiveWorkoutState,
  type WorkoutEvent,
  type WorkoutState,
} from '../model/workoutState'
import { getCurrentSessionLogRows } from '../model/currentSessionLog'
import { getFinishReviewSummary } from '../model/finishReview'
import type { WorkoutRuntimeContract } from '../runtime/workoutRuntime'
import { getActiveDurationMs, getRestTiming } from '../model/workoutTiming'
import { CurrentSessionRegion } from './CurrentSessionRegion'
import { DiscardWorkoutConfirmation } from './DiscardWorkoutConfirmation'
import { FinishReview } from './FinishReview'
import { MobileSetLog } from './MobileSetLog'
import { WorkoutActionsMenu } from './WorkoutActionsMenu'
import { SaveSuccess } from './SaveSuccess'
import './WorkoutTimer.css'

const DEFAULT_REST_TARGET_MS = 90_000
const DISPLAY_TICK_MS = 1_000
const REST_ADJUSTMENT_MS = 10_000
const SAVE_SUCCESS_DURATION_MS = 1_400

export type WorkoutTimerProps = Readonly<{
  runtime: WorkoutRuntimeContract
  createId?: () => string
  now?: () => number
  restTargetMs?: number
  lowRiskConfirmationRequired?: boolean
}>

type SetCorrectionRequest = Readonly<{
  setId: string
  setNumber: number
}>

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

function hasWorkoutSession(state: WorkoutState) {
  return state.status !== 'idle' && state.status !== 'completed'
}

function getLiveContextLabel(state: LiveWorkoutState) {
  if (state.status === 'active-set') {
    return `Set ${state.session.sets.length + 1}`
  }

  const owningSet = state.session.sets[state.session.sets.length - 1]
  return owningSet ? `Rest · Set ${owningSet.setNumber}` : 'Rest'
}

export function WorkoutTimer({
  runtime,
  createId = createStableId,
  now = Date.now,
  restTargetMs = DEFAULT_REST_TARGET_MS,
  lowRiskConfirmationRequired = true,
}: WorkoutTimerProps) {
  const mountedRef = useRef(true)
  const pendingRef = useRef(false)
  const subscribe = useCallback(
    (listener: () => void) => runtime.subscribe(() => listener()),
    [runtime],
  )
  const getSnapshot = useCallback(() => runtime.getState(), [runtime])
  const state = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
  const getAlertSnapshot = useCallback(
    () => runtime.isRestAlertActive(),
    [runtime],
  )
  const alertActive = useSyncExternalStore(
    subscribe,
    getAlertSnapshot,
    getAlertSnapshot,
  )
  const [renderNowMs, setRenderNowMs] = useState(() => now())
  const [pending, setPending] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [surface, setSurface] = useState<'timer' | 'set-log'>('timer')
  const [setLogInitialFocus, setSetLogInitialFocus] = useState<'back' | 'undo'>(
    'back',
  )
  const [discardConfirmationOpen, setDiscardConfirmationOpen] = useState(false)
  const [setCorrectionConfirmation, setSetCorrectionConfirmation] =
    useState<SetCorrectionRequest | null>(null)
  const setLogTriggerRef = useRef<HTMLButtonElement>(null)
  const setUndoTriggerRef = useRef<HTMLButtonElement>(null)
  const workoutActionsTriggerRef = useRef<HTMLButtonElement>(null)
  const liveHeadingRef = useRef<HTMLHeadingElement>(null)
  const completeNextSetRef = useRef<HTMLButtonElement>(null)
  const idleHeadingRef = useRef<HTMLHeadingElement>(null)
  const restoreSetLogFocusRef = useRef(false)
  const restoreFinishFocusRef = useRef(false)
  const restoreIdleFocusRef = useRef(false)
  const restoreDiscardTriggerFocusRef = useRef(false)
  const restoreSetUndoTriggerFocusRef = useRef(false)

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
    async (
      event: WorkoutEvent,
      failureMessage = 'Unable to update workout. Try again.',
    ) => {
      if (pendingRef.current) {
        return
      }

      pendingRef.current = true
      setPending(true)
      setError(null)

      try {
        const nextState = await runtime.dispatch(event)
        if (mountedRef.current) {
          if (!hasWorkoutSession(nextState)) {
            restoreSetLogFocusRef.current = false
            setSurface('timer')
          }
          setRenderNowMs(now())
        }
        return nextState
      } catch {
        if (mountedRef.current) {
          setError(failureMessage)
        }
        return null
      } finally {
        pendingRef.current = false
        if (mountedRef.current) {
          setPending(false)
        }
      }
    },
    [now, runtime],
  )

  useEffect(() => {
    if (state.status !== 'completed') {
      return
    }

    const handle = globalThis.setTimeout(() => {
      restoreIdleFocusRef.current = true
      void dispatch({ type: 'completionAcknowledged' })
    }, SAVE_SUCCESS_DURATION_MS)

    return () => globalThis.clearTimeout(handle)
  }, [dispatch, state.status])

  useEffect(() => {
    if (
      state.status !== 'idle' ||
      discardConfirmationOpen ||
      !restoreIdleFocusRef.current
    ) {
      return
    }

    restoreIdleFocusRef.current = false
    idleHeadingRef.current?.focus()
  }, [discardConfirmationOpen, state.status])

  useEffect(() => {
    if (discardConfirmationOpen || !restoreDiscardTriggerFocusRef.current) {
      return
    }

    restoreDiscardTriggerFocusRef.current = false
    workoutActionsTriggerRef.current?.focus()
  }, [discardConfirmationOpen])

  useEffect(() => {
    if (setCorrectionConfirmation || !restoreSetUndoTriggerFocusRef.current) {
      return
    }

    restoreSetUndoTriggerFocusRef.current = false
    setUndoTriggerRef.current?.focus()
  }, [setCorrectionConfirmation])

  const elapsed = formatDuration(getActiveDurationMs(state, renderNowMs))
  const restTiming = getRestTiming(state, renderNowMs)
  const setCount = getSessionSetCount(state)
  const upcomingSetNumber = setCount + 1
  const currentSessionRows = getCurrentSessionLogRows(state)
  const hasWorkout = hasWorkoutSession(state)

  useEffect(() => {
    if (surface !== 'timer' || !restoreSetLogFocusRef.current) {
      return
    }

    restoreSetLogFocusRef.current = false
    setLogTriggerRef.current?.focus()
  }, [surface])

  useEffect(() => {
    if (!restoreFinishFocusRef.current || !isLiveState(state)) {
      return
    }

    restoreFinishFocusRef.current = false
    liveHeadingRef.current?.focus()
  }, [state])

  const closeSetLog = () => {
    restoreSetLogFocusRef.current = true
    setSurface('timer')
  }

  const discardWorkout = async () => {
    restoreIdleFocusRef.current = true
    await dispatch(
      { type: 'workoutDiscarded' },
      'Unable to discard workout. Your workout is still available.',
    )

    if (runtime.getState().status === 'idle') {
      setDiscardConfirmationOpen(false)
    } else {
      restoreIdleFocusRef.current = false
    }
  }

  const requestDiscardWorkout = () => {
    if (lowRiskConfirmationRequired) {
      setError(null)
      setDiscardConfirmationOpen(true)
      return
    }

    void discardWorkout()
  }

  const undoLatestSet = async (request: SetCorrectionRequest) => {
    const atMs = now()
    const nextState = await dispatch(
      {
        type: 'setCompletionUndone',
        setId: request.setId,
        atMs,
      },
      'Unable to undo set completion. Your set is still in the log. Try again.',
    )

    if (!nextState || !mountedRef.current) {
      return
    }

    const setStillExists = getCurrentSessionLogRows(nextState).some(
      (row) => row.setId === request.setId,
    )
    if (setStillExists) {
      setError(
        'Unable to undo set completion. Your set is still in the log. Try again.',
      )
      return
    }

    setSetLogInitialFocus('back')
    setSetCorrectionConfirmation(null)
  }

  const requestSetUndo = (setId: string) => {
    const row = currentSessionRows.find(
      (candidate) =>
        candidate.setId === setId && candidate.undoCompletionAvailable,
    )
    if (!row) {
      return
    }

    const request: SetCorrectionRequest = {
      setId: row.setId,
      setNumber: row.setNumber,
    }

    if (lowRiskConfirmationRequired) {
      setError(null)
      setSetCorrectionConfirmation(request)
      return
    }

    void undoLatestSet(request)
  }

  const workoutActions = (
    <WorkoutActionsMenu
      disabled={pending}
      onDiscardRequested={requestDiscardWorkout}
      triggerRef={workoutActionsTriggerRef}
    />
  )

  const setLogTrigger = hasWorkout ? (
    <button
      aria-label="Open set log"
      className="ui-button ui-button--secondary timer-surface__set-log-trigger"
      onClick={() => {
        setSetLogInitialFocus('back')
        setSurface('set-log')
      }}
      ref={setLogTriggerRef}
      type="button"
    >
      Set log
    </button>
  ) : null

  const blockingConfirmation = setCorrectionConfirmation ? (
    <BlockingConfirmation
      confirmLabel="Undo completion"
      description={`This removes Set ${setCorrectionConfirmation.setNumber} and restores the workout to the state before it was completed.`}
      error={error}
      onCancel={() => {
        if (surface === 'set-log') {
          setSetLogInitialFocus('undo')
        } else {
          restoreSetUndoTriggerFocusRef.current = true
        }
        setError(null)
        setSetCorrectionConfirmation(null)
      }}
      onConfirm={() => void undoLatestSet(setCorrectionConfirmation)}
      pending={pending}
      pendingConfirmLabel="Undoing…"
      title="Undo set completion?"
    />
  ) : discardConfirmationOpen ? (
    <DiscardWorkoutConfirmation
      error={error}
      onCancel={() => {
        restoreDiscardTriggerFocusRef.current = true
        setError(null)
        setDiscardConfirmationOpen(false)
      }}
      onConfirm={() => void discardWorkout()}
      pending={pending}
    />
  ) : null

  const renderWorkspace = (timerSurface: ReactNode) => (
    <>
      <div
        className={`workout-workspace${hasWorkout ? ' workout-workspace--with-session' : ''}`}
      >
        {timerSurface}
        {hasWorkout ? (
          <CurrentSessionRegion
            onUndoRequested={requestSetUndo}
            undoDisabled={pending}
            undoTriggerRef={setUndoTriggerRef}
            rows={currentSessionRows}
          />
        ) : null}
      </div>
      {blockingConfirmation}
    </>
  )

  if (surface === 'set-log' && hasWorkout) {
    return (
      <>
        <MobileSetLog
          {...(setLogInitialFocus === 'undo'
            ? { initialFocusRef: setUndoTriggerRef }
            : {})}
          error={blockingConfirmation ? null : error}
          onUndoRequested={requestSetUndo}
          undoDisabled={pending}
          undoTriggerRef={setUndoTriggerRef}
          onClose={closeSetLog}
          rows={currentSessionRows}
        />
        {blockingConfirmation}
      </>
    )
  }

  if (state.status === 'completed') {
    return (
      <>
        <SaveSuccess />
        {blockingConfirmation}
      </>
    )
  }

  if (state.status === 'idle') {
    return renderWorkspace(
      <section
        aria-labelledby="timer-idle-title"
        className="timer-surface timer-surface--idle"
      >
        <div className="timer-surface__state">
          <p className="timer-surface__eyebrow">Timer</p>
          <h1 id="timer-idle-title" ref={idleHeadingRef} tabIndex={-1}>
            Ready
          </h1>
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
        {!blockingConfirmation && error ? (
          <p className="timer-surface__error" role="alert">
            {error}
          </p>
        ) : null}
      </section>,
    )
  }

  if (state.status === 'paused') {
    const pausedContext = getLiveContextLabel(state.previous)
    return renderWorkspace(
      <section
        aria-labelledby="timer-paused-title"
        className="timer-surface timer-surface--paused"
      >
        <div className="timer-surface__topline">
          <p className="timer-surface__eyebrow">{pausedContext}</p>
          <div className="timer-surface__top-actions">
            {setLogTrigger}
            {workoutActions}
          </div>
        </div>
        <div className="timer-surface__state">
          <h1 id="timer-paused-title">Paused</h1>
          {restTiming ? (
            <p className="timer-rest-state__target">
              Rest target {formatDuration(restTiming.targetMs)}
            </p>
          ) : null}
          <p className="timer-surface__elapsed">Workout {elapsed}</p>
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
        {!blockingConfirmation && error ? (
          <p className="timer-surface__error" role="alert">
            {error}
          </p>
        ) : null}
      </section>,
    )
  }

  if (state.status === 'active-set') {
    return renderWorkspace(
      <section
        aria-labelledby="timer-active-title"
        className="timer-surface timer-surface--active"
      >
        <div className="timer-surface__topline">
          <p className="timer-surface__eyebrow">Set {upcomingSetNumber}</p>
          <div className="timer-surface__top-actions">
            {setLogTrigger}
            {workoutActions}
          </div>
        </div>
        <div className="timer-surface__state">
          <h1 id="timer-active-title" ref={liveHeadingRef} tabIndex={-1}>
            Ready
          </h1>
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
        {!blockingConfirmation && error ? (
          <p className="timer-surface__error" role="alert">
            {error}
          </p>
        ) : null}
      </section>,
    )
  }

  if (state.status === 'finishing') {
    return (
      <>
        <FinishReview
          error={blockingConfirmation ? null : error}
          formatDuration={formatDuration}
          onContinue={() => {
            restoreFinishFocusRef.current = true
            void dispatch({ type: 'finishCancelled', atMs: now() }).then(() => {
              if (!isLiveState(runtime.getState())) {
                restoreFinishFocusRef.current = false
              }
            })
          }}
          onSave={() => {
            if (pendingRef.current) {
              return
            }

            setSaving(true)
            void dispatch(
              { type: 'sessionSaved' },
              'Unable to save workout. Your workout is still available.',
            ).finally(() => {
              if (mountedRef.current) {
                setSaving(false)
              }
            })
          }}
          pending={pending}
          saving={saving}
          secondaryActions={workoutActions}
          summary={getFinishReviewSummary(state)}
        />
        {blockingConfirmation}
      </>
    )
  }

  if (
    (state.status !== 'resting' && state.status !== 'resting-overtime') ||
    !restTiming
  ) {
    return blockingConfirmation
  }

  const currentSet = state.session.sets[state.session.sets.length - 1]
  if (!currentSet) {
    return blockingConfirmation
  }

  const overtime = state.status === 'resting-overtime'
  const restDisplay = overtime
    ? `-${formatDuration(restTiming.overtimeMs)}`
    : formatDuration(Math.max(0, restTiming.remainingMs))

  return renderWorkspace(
    <section
      aria-labelledby="timer-rest-title"
      className={`timer-surface timer-surface--rest${overtime ? ' timer-surface--overtime' : ''}`}
    >
      <div className="timer-surface__topline">
        <p className="timer-surface__eyebrow">{getLiveContextLabel(state)}</p>
        <div className="timer-surface__top-actions">
          {setLogTrigger}
          {workoutActions}
        </div>
      </div>

      <div className="timer-surface__state timer-rest-state">
        <h1
          className="timer-rest-state__timer"
          id="timer-rest-title"
          ref={liveHeadingRef}
          tabIndex={-1}
        >
          {restDisplay}
        </h1>
        <p className="timer-rest-state__target">
          Rest target {formatDuration(restTiming.targetMs)}
        </p>
        <p className="timer-surface__elapsed">Workout {elapsed}</p>
      </div>

      <div className="timer-surface__actions timer-rest-actions">
        <div className="timer-rest-actions__tools">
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
          {alertActive ? (
            <Button
              onClick={() => {
                runtime.stopRestAlert(currentSet.id)
                completeNextSetRef.current?.focus()
              }}
            >
              Stop alert
            </Button>
          ) : null}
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
          ref={completeNextSetRef}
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
      {!blockingConfirmation && error ? (
        <p className="timer-surface__error" role="alert">
          {error}
        </p>
      ) : null}
    </section>,
  )
}
