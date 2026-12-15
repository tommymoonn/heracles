import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react'

import { BlockingConfirmation, Button, LucideIcon } from '../../../shared/ui'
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
import { TimerStage, type RestProgress } from './TimerStage'

const DEFAULT_REST_TARGET_MS = 90_000
const DISPLAY_TICK_MS = 1_000
const REST_ADJUSTMENT_MS = 10_000
const SAVE_SUCCESS_DURATION_MS = 1_400
const PHASE_SWAP_MS = 180
const EASE_OUT = 'cubic-bezier(0.23, 1, 0.32, 1)'

function prefersReducedMotion() {
  try {
    return globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  } catch {
    return false
  }
}

/**
 * When the phase changes, the clock means something different. The stage
 * centre (lead) and the primary action's label (together, same timing
 * family) fade in from a slight blur so the swap reads as one change rather
 * than two overlapping states.
 */
function playPhaseSwap(frame: HTMLElement | null) {
  const center = frame?.querySelector<HTMLElement>('[data-stage-center]')
  if (!center || typeof center.animate !== 'function') return

  const reduce = prefersReducedMotion()
  center.animate(
    reduce
      ? [{ opacity: 0.35 }, { opacity: 1 }]
      : [
          { opacity: 0.35, filter: 'blur(2px)' },
          { opacity: 1, filter: 'blur(0px)' },
        ],
    { duration: PHASE_SWAP_MS, easing: EASE_OUT },
  )

  const primary = frame?.querySelector<HTMLElement>(
    '[data-stage-primary] > button',
  )
  if (primary) {
    const color = getComputedStyle(primary).color
    primary.animate([{ color: 'transparent' }, { color }], {
      duration: PHASE_SWAP_MS,
      easing: EASE_OUT,
    })
  }
}

export type WorkoutTimerProps = Readonly<{
  runtime: WorkoutRuntimeContract
  createId?: () => string
  now?: () => number
  restTargetMs?: number
  lowRiskConfirmationRequired?: boolean
  onOpenRestSettings?: () => void
  onOpenSavedSession?: (sessionId: string) => void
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
  return owningSet ? `Set ${owningSet.setNumber} done` : 'Rest'
}

function getWorkoutStateAnnouncement(
  previousState: WorkoutState | null,
  nextState: WorkoutState,
  nowMs: number,
): string | null {
  if (!previousState) return null

  if (previousState.status === 'idle' && nextState.status === 'active-set') {
    return 'Workout started. Working set in progress.'
  }

  if (isLiveState(previousState) && nextState.status === 'paused') {
    return 'Workout paused. Timer stopped.'
  }

  if (previousState.status === 'paused' && isLiveState(nextState)) {
    return 'Workout resumed.'
  }

  if (isLiveState(previousState) && nextState.status === 'finishing') {
    return 'Finish workout review. Save session or continue workout.'
  }

  if (previousState.status === 'finishing' && isLiveState(nextState)) {
    return 'Workout continued.'
  }

  if (
    previousState.status === 'finishing' &&
    nextState.status === 'completed'
  ) {
    return 'Session saved to Records.'
  }

  if (
    previousState.status !== 'idle' &&
    previousState.status !== 'completed' &&
    nextState.status === 'idle'
  ) {
    return 'Workout discarded.'
  }

  const previousSetCount = getSessionSetCount(previousState)
  const nextSetCount = getSessionSetCount(nextState)
  if (
    nextSetCount > previousSetCount &&
    (nextState.status === 'resting' || nextState.status === 'resting-overtime')
  ) {
    return `Set ${nextSetCount} complete. Rest started for ${formatDuration(nextState.rest.targetDurationMs)}.`
  }

  if (nextSetCount < previousSetCount) {
    return 'Latest set removed. Working set in progress.'
  }

  if (
    (previousState.status === 'resting' ||
      previousState.status === 'resting-overtime') &&
    (nextState.status === 'resting' ||
      nextState.status === 'resting-overtime') &&
    previousState.rest.targetDurationMs !== nextState.rest.targetDurationMs
  ) {
    const rest = getRestTiming(nextState, nowMs)
    if (!rest) return 'Rest adjusted.'
    const remaining =
      rest.remainingMs < 0
        ? `Over target by ${formatDuration(rest.overtimeMs)}`
        : `${formatDuration(rest.remainingMs)} remaining`
    return `Rest adjusted. ${remaining}.`
  }

  if (
    previousState.status === 'resting' &&
    nextState.status === 'resting-overtime'
  ) {
    return 'Rest target reached. Overtime started.'
  }

  return null
}

export function WorkoutTimer({
  runtime,
  createId = createStableId,
  now = Date.now,
  restTargetMs = DEFAULT_REST_TARGET_MS,
  lowRiskConfirmationRequired = true,
  onOpenRestSettings,
  onOpenSavedSession,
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
  const [announcement, setAnnouncement] = useState('')
  const previousAnnouncementStateRef = useRef<WorkoutState | null>(null)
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
    const previousState = previousAnnouncementStateRef.current
    previousAnnouncementStateRef.current = state
    const nextAnnouncement = getWorkoutStateAnnouncement(
      previousState,
      state,
      now(),
    )
    if (nextAnnouncement) setAnnouncement(nextAnnouncement)
  }, [now, state])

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

  const restTiming = getRestTiming(state, renderNowMs)

  const frameRef = useRef<HTMLDivElement>(null)
  const previousPhaseRef = useRef<WorkoutState['status'] | null>(null)
  useLayoutEffect(() => {
    const previous = previousPhaseRef.current
    previousPhaseRef.current = state.status
    if (previous !== null && previous !== state.status) {
      playPhaseSwap(frameRef.current)
    }
  }, [state.status])
  const setCount = getSessionSetCount(state)
  const upcomingSetNumber = setCount + 1
  const currentSessionRows = getCurrentSessionLogRows(state)
  const canShowSetLog = state.status !== 'idle'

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

  const setLogTrigger =
    state.status !== 'idle' ? (
      <button
        aria-label="Open set log"
        className="press hidden h-10 items-center gap-1.5 pointer-coarse:h-11 rounded-control border-0 bg-transparent px-2.5 text-[13px] font-button text-muted tabular-nums hover:bg-raised hover:text-text focus-visible:outline-2 focus-visible:outline-focus tablet-down:inline-flex"
        onClick={() => {
          setSetLogInitialFocus('back')
          setSurface('set-log')
        }}
        ref={setLogTriggerRef}
        type="button"
      >
        <LucideIcon name="list" size={15} />
        Log {setCount}
      </button>
    ) : null

  const blockingConfirmation = setCorrectionConfirmation ? (
    <BlockingConfirmation
      confirmLabel="Undo set"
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
      title="Undo last set?"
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

  const renderFrame = (content: ReactNode, withSetLog = false) => (
    <>
      {/* The navigation already names this page; the heading stays for
          assistive technology and gives the clock all the vertical room. */}
      <h1 className="sr-only">Timer</h1>
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_340px] items-stretch gap-4 wide-down:grid-cols-1 mobile-down:-mt-5">
        <div
          aria-hidden={surface === 'set-log' ? true : undefined}
          className="relative min-w-0 rounded-control border border-line bg-surface mobile-down:rounded-none mobile-down:border-0 mobile-down:bg-transparent forced-colors:border-[CanvasText]"
          data-timer-frame
          ref={frameRef}
        >
          {content}
        </div>
        {surface !== 'set-log' ? (
          <CurrentSessionRegion
            onUndoRequested={withSetLog ? requestSetUndo : undefined}
            rows={currentSessionRows}
            undoDisabled={pending}
            undoTriggerRef={setUndoTriggerRef}
          />
        ) : null}
      </div>
      {surface === 'set-log' && canShowSetLog ? (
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
      ) : null}
      {blockingConfirmation}
      <div
        aria-atomic="true"
        aria-live="polite"
        className="sr-only"
        role="status"
      >
        {announcement}
      </div>
    </>
  )

  const stageControls = (
    <>
      {setLogTrigger}
      {workoutActions}
    </>
  )

  const finishAction = (
    <Button
      disabled={pending}
      onClick={() => void dispatch({ type: 'finishRequested', atMs: now() })}
    >
      Finish workout
    </Button>
  )

  const pauseAction = (
    <Button
      aria-label="Pause workout"
      disabled={pending}
      onClick={() => void dispatch({ type: 'workoutPaused', atMs: now() })}
    >
      <LucideIcon name="pause" size={15} />
      Pause
    </Button>
  )

  const completeSet = () => {
    runtime.primeRestAlert()
    void dispatch({
      type: 'setCompleted',
      atMs: now(),
      setId: createId(),
      restTargetMs,
    })
  }

  const visibleError = blockingConfirmation ? null : error
  const restProgress: RestProgress | null = restTiming
    ? {
        ratio:
          restTiming.targetMs > 0
            ? restTiming.remainingMs / restTiming.targetMs
            : 0,
        over: restTiming.remainingMs < 0,
      }
    : null
  const restMetric = formatDuration(restTiming?.targetMs ?? restTargetMs)
  const elapsed = formatDuration(getActiveDurationMs(state, renderNowMs))

  if (state.status === 'completed') {
    return renderFrame(
      <SaveSuccess
        duration={formatDuration(
          getActiveDurationMs(state, state.finishedAtMs),
        )}
        completedSets={setCount}
        restTarget={restMetric}
        controls={setLogTrigger}
        onStartNewWorkout={() => {
          restoreIdleFocusRef.current = true
          void dispatch({ type: 'completionAcknowledged' })
        }}
        {...(onOpenSavedSession
          ? {
              onViewSavedSession: () => {
                void dispatch({ type: 'completionAcknowledged' })
                onOpenSavedSession(state.session.id)
              },
            }
          : {})}
      />,
      true,
    )
  }

  if (state.status === 'finishing') {
    return renderFrame(
      <FinishReview
        error={visibleError}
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
          if (pendingRef.current) return
          setSaving(true)
          void dispatch(
            { type: 'sessionSaved' },
            'Unable to save workout. Your workout is still available.',
          ).finally(() => {
            if (mountedRef.current) setSaving(false)
          })
        }}
        pending={pending}
        saving={saving}
        controls={stageControls}
        restTarget={restMetric}
        summary={getFinishReviewSummary(state)}
      />,
      true,
    )
  }

  if (state.status === 'idle') {
    return renderFrame(
      <TimerStage
        clock="00:00"
        clockRef={idleHeadingRef}
        completedSets={0}
        context="SESSION TIMER"
        elapsed="00:00"
        footerActions={
          <Button
            disabled={!onOpenRestSettings}
            onClick={onOpenRestSettings}
            variant="quiet"
          >
            <LucideIcon name="settings" size={15} />
            Rest settings
          </Button>
        }
        idle
        phase="idle"
        primaryAction={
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
            size="large"
            variant="primary"
          >
            Start workout
            <LucideIcon name="arrow-right" size={18} />
          </Button>
        }
        restTarget={formatDuration(restTargetMs)}
        status="Ready"
        error={visibleError}
      />,
    )
  }

  if (state.status === 'paused') {
    const pausedRest =
      state.previous.status !== 'active-set' && restTiming !== null
    const pausedClock =
      pausedRest && restTiming
        ? `${restTiming.remainingMs < 0 ? '+' : ''}${formatDuration(Math.abs(restTiming.remainingMs))}`
        : elapsed

    return renderFrame(
      <TimerStage
        clock={pausedClock}
        completedSets={setCount}
        context="TIMER STOPPED"
        controls={stageControls}
        elapsed={elapsed}
        error={visibleError}
        footerActions={
          <>
            {finishAction}
            <Button
              disabled={pending}
              onClick={requestDiscardWorkout}
              variant="danger"
            >
              Discard
            </Button>
          </>
        }
        phase="paused"
        restProgress={pausedRest ? restProgress : null}
        primaryAction={
          <Button
            disabled={pending}
            fullWidth
            onClick={() =>
              void dispatch({ type: 'workoutResumed', atMs: now() })
            }
            size="large"
            variant="primary"
          >
            Resume workout
            <LucideIcon name="play" size={18} />
          </Button>
        }
        restTarget={restMetric}
        setContext={getLiveContextLabel(state.previous)}
        status="Paused"
        title="Resume when ready"
      />,
      true,
    )
  }

  if (state.status === 'active-set') {
    return renderFrame(
      <TimerStage
        clock={elapsed}
        clockRef={liveHeadingRef}
        completedSets={setCount}
        context="SESSION TIME"
        controls={stageControls}
        elapsed={elapsed}
        error={visibleError}
        footerActions={
          <>
            {pauseAction}
            {finishAction}
          </>
        }
        phase="active"
        primaryAction={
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
            size="large"
            variant="primary"
          >
            Complete set
            <LucideIcon name="check" size={18} />
          </Button>
        }
        restTarget={restMetric}
        setContext={`Set ${upcomingSetNumber}`}
        status="Working"
        title="Set in progress"
      />,
      true,
    )
  }

  if (
    (state.status !== 'resting' && state.status !== 'resting-overtime') ||
    !restTiming
  ) {
    return blockingConfirmation
  }

  const currentSet = state.session.sets[state.session.sets.length - 1]
  if (!currentSet) return blockingConfirmation

  const overtime = state.status === 'resting-overtime'
  const restDisplay = overtime
    ? `+${formatDuration(restTiming.overtimeMs)}`
    : formatDuration(Math.max(0, restTiming.remainingMs))

  const adjustments = (
    <>
      <Button
        aria-label="−10s"
        className="min-w-[112px]"
        disabled={pending || restTiming.targetMs === 0}
        onClick={() =>
          void dispatch({
            type: 'restTargetAdjusted',
            atMs: now(),
            deltaMs: -REST_ADJUSTMENT_MS,
          })
        }
      >
        <LucideIcon name="minus" size={15} />
        10 sec
      </Button>
      <Button
        aria-label="+10s"
        className="min-w-[112px]"
        disabled={pending}
        onClick={() =>
          void dispatch({
            type: 'restTargetAdjusted',
            atMs: now(),
            deltaMs: REST_ADJUSTMENT_MS,
          })
        }
      >
        <LucideIcon name="plus" size={15} />
        10 sec
      </Button>
      {alertActive ? (
        <Button
          className="px-3 text-danger"
          onClick={() => {
            runtime.stopRestAlert(currentSet.id)
            completeNextSetRef.current?.focus()
          }}
          variant="quiet"
        >
          Stop alert
        </Button>
      ) : null}
    </>
  )

  return renderFrame(
    <TimerStage
      adjustments={adjustments}
      clock={restDisplay}
      clockRef={liveHeadingRef}
      completedSets={setCount}
      context={overtime ? 'REST OVERTIME' : 'REST REMAINING'}
      controls={stageControls}
      elapsed={elapsed}
      error={visibleError}
      footerActions={
        <>
          {pauseAction}
          {finishAction}
        </>
      }
      phase={overtime ? 'overtime' : 'rest'}
      restProgress={restProgress}
      primaryAction={
        <Button
          disabled={pending}
          fullWidth
          onClick={completeSet}
          ref={completeNextSetRef}
          size="large"
          variant="primary"
        >
          Complete next set
          <LucideIcon name="check" size={18} />
        </Button>
      }
      restTarget={restMetric}
      setContext={getLiveContextLabel(state)}
      status={overtime ? 'Over target' : 'Resting'}
      title={overtime ? 'Rest target passed' : 'Next set when ready'}
    />,
    true,
  )
}
