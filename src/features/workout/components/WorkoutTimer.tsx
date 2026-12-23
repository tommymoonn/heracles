import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react'

import {
  BlockingConfirmation,
  Button,
  IconButton,
  LucideIcon,
} from '../../../shared/ui'
import { formatClock, formatCountdown } from '../../../shared/lib/duration'
import { prefersReducedMotion } from '../../../shared/lib/reducedMotion'
import { createStableId } from '../../../shared/lib/stableId'
import { type WorkoutEvent, type WorkoutState } from '../model/workoutState'
import { getCurrentSessionLogRows } from '../model/currentSessionLog'
import { getFinishReviewSummary } from '../model/finishReview'
import type { WorkoutRuntimeContract } from '../runtime/workoutRuntime'
import { getActiveDurationMs, getRestTiming } from '../model/workoutTiming'
import { useScreenWakeLock } from '../hooks/useScreenWakeLock'
import { DiscardWorkoutConfirmation } from './DiscardWorkoutConfirmation'
import { FinishReview } from './FinishReview'
import { MobileSetLog } from './MobileSetLog'
import { WorkoutActionsMenu } from './WorkoutActionsMenu'
import { SaveSuccess, type SavedFrom } from './SaveSuccess'
import { RestClay } from './RestClay'
import { TimerStage } from './TimerStage'

const DEFAULT_REST_TARGET_MS = 90_000
const DISPLAY_TICK_MS = 1_000
const REST_ADJUSTMENT_MS = 10_000
/** Buttons stop here; Settings still accepts any length. */
const MIN_REST_TARGET_MS = 10_000
/** Saving is nearly always instant; naming it then would only flash. */
const SAVING_LABEL_DELAY_MS = 300
const PHASE_SWAP_MS = 180
/** A forgotten workout must not keep the screen on all day. */
const KEEP_AWAKE_MS = 10 * 60_000
const EASE_OUT = 'cubic-bezier(0.23, 1, 0.32, 1)'

/**
 * When the phase changes, the figure means something different. The stage
 * centre fades in from a slight blur so the swap reads as one change rather
 * than two overlapping states.
 */
function playPhaseSwap(frame: HTMLElement | null) {
  const center = frame?.querySelector<HTMLElement>('[data-numeral]')
  if (!center || typeof center.animate !== 'function') return

  center.animate(
    prefersReducedMotion()
      ? [{ opacity: 0.35 }, {}]
      : [{ opacity: 0.35, filter: 'blur(4px)' }, { filter: 'blur(0px)' }],
    { duration: PHASE_SWAP_MS, easing: EASE_OUT },
  )
}

/** Keys pressed on these already mean something else. */
const SPACE_OWNERS =
  'a, button, input, select, textarea, dialog, [role="menu"], [contenteditable]'

export type WorkoutTimerProps = Readonly<{
  runtime: WorkoutRuntimeContract
  createId?: () => string
  now?: () => number
  restTargetMs?: number
  lowRiskConfirmationRequired?: boolean
  /** Saves the rest length for coming sets. Throws when it cannot. */
  onRestTargetChange?: (restTargetMs: number) => void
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

  if (
    (isLiveState(previousState) || previousState.status === 'paused') &&
    nextState.status === 'finishing'
  ) {
    return 'Finish workout review. Save workout or keep going.'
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
    return `Set ${nextSetCount} complete. Rest started for ${formatClock(nextState.rest.targetDurationMs)}.`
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
        ? 'Rest over'
        : `${formatCountdown(rest.remainingMs)} remaining`
    return `Rest adjusted. ${remaining}.`
  }

  if (
    previousState.status === 'resting' &&
    nextState.status === 'resting-overtime'
  ) {
    return `Rest over. Go, set ${nextSetCount + 1}.`
  }

  return null
}

export function WorkoutTimer({
  runtime,
  createId = createStableId,
  now = Date.now,
  restTargetMs = DEFAULT_REST_TARGET_MS,
  lowRiskConfirmationRequired = true,
  onRestTargetChange,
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
  const [savedFrom, setSavedFrom] = useState<SavedFrom | null>(null)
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
  const stageUndoTriggerRef = useRef<HTMLButtonElement>(null)
  const workoutActionsTriggerRef = useRef<HTMLButtonElement>(null)
  const liveHeadingRef = useRef<HTMLHeadingElement>(null)
  const completeSetButtonRef = useRef<HTMLButtonElement>(null)
  const idleHeadingRef = useRef<HTMLHeadingElement>(null)
  const restoreSetLogFocusRef = useRef(false)
  const restoreFinishFocusRef = useRef(false)
  const restoreIdleFocusRef = useRef(false)
  const restoreDiscardTriggerFocusRef = useRef(false)
  const restoreSetUndoTriggerFocusRef = useRef(false)
  const focusNumeralAfterUndoRef = useRef(false)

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

  // The saved screen waits for the user. Leaving the Timer is an answer too:
  // coming back shows the start.
  useEffect(
    () => () => {
      if (runtime.getState().status !== 'completed') return
      runtime.dispatch({ type: 'completionAcknowledged' }).catch(() => {
        // The app is closing; there is no screen left to update.
      })
    },
    [runtime],
  )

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
    ;(setUndoTriggerRef.current ?? stageUndoTriggerRef.current)?.focus()
  }, [setCorrectionConfirmation])

  const restTiming = getRestTiming(state, renderNowMs)
  const waitingMs = restTiming
    ? restTiming.overtimeMs
    : getActiveDurationMs(state, renderNowMs)
  useScreenWakeLock(isLiveState(state) && waitingMs < KEEP_AWAKE_MS)

  const frameRef = useRef<HTMLDivElement>(null)
  const previousPhaseRef = useRef<WorkoutState['status'] | null>(null)
  useLayoutEffect(() => {
    const previous = previousPhaseRef.current
    previousPhaseRef.current = state.status
    // Saving has its own change of scene, see SaveSuccess.
    if (state.status === 'completed') return
    if (previous !== null && previous !== state.status) {
      playPhaseSwap(frameRef.current)
    }
  }, [state.status])
  const setCount = getSessionSetCount(state)
  const upcomingSetNumber = setCount + 1
  const currentSessionRows = getCurrentSessionLogRows(state)
  const canShowSetLog = state.status !== 'idle'
  const completedAtMs = currentSessionRows
    .map((row) => row.completionElapsedMs)
    .reverse()

  useEffect(() => {
    if (setCorrectionConfirmation || !focusNumeralAfterUndoRef.current) return

    focusNumeralAfterUndoRef.current = false
    liveHeadingRef.current?.focus()
  }, [setCorrectionConfirmation, state])

  useEffect(() => {
    if (surface !== 'timer' || !restoreSetLogFocusRef.current) {
      return
    }

    restoreSetLogFocusRef.current = false
    // Undoing the only set removes the trigger; the clock takes focus instead.
    ;(setLogTriggerRef.current ?? liveHeadingRef.current)?.focus()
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

    // From the stage, the button that asked now names another set or is gone.
    focusNumeralAfterUndoRef.current = surface === 'timer'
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

  // The log is reference, not something to act on mid-set, so it stays one
  // tap away instead of sharing the screen with the clock. The trigger only
  // appears once there is a set to show.
  const setLogTrigger =
    state.status !== 'idle' && setCount > 0 ? (
      <IconButton
        label="Open set log"
        onClick={() => {
          setSetLogInitialFocus('back')
          setSurface('set-log')
        }}
        ref={setLogTriggerRef}
      >
        <LucideIcon name="list" size={18} />
      </IconButton>
    ) : null

  const latestRow = currentSessionRows[0]
  const undoTrigger =
    isLiveState(state) && latestRow?.undoCompletionAvailable ? (
      <Button
        className="px-2.5"
        disabled={pending}
        onClick={() => requestSetUndo(latestRow.setId)}
        ref={stageUndoTriggerRef}
        size="small"
        variant="quiet"
      >
        Undo set {latestRow.setNumber}
      </Button>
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

  const renderFrame = (content: ReactNode) => (
    <>
      {/* The navigation already names this page; the heading stays for
          assistive technology and gives the clock all the vertical room. */}
      <h1 className="sr-only">Timer</h1>
      <div
        aria-hidden={surface === 'set-log' ? true : undefined}
        className="w-full min-w-0"
        data-timer-frame
        ref={frameRef}
      >
        {content}
        <RestClay
          remainingMs={restTiming?.remainingMs ?? 0}
          fired={state.status === 'completed'}
          running={state.status === 'resting'}
          targetMs={restTiming?.targetMs ?? 0}
        />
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
      {undoTrigger}
      {setLogTrigger}
      {workoutActions}
    </>
  )

  const finishAction = (
    <Button
      aria-label="Finish workout"
      disabled={pending}
      onClick={() => void dispatch({ type: 'finishRequested', atMs: now() })}
    >
      Finish
    </Button>
  )

  const pauseAction = (
    <Button
      aria-label="Pause workout"
      disabled={pending}
      onClick={() => void dispatch({ type: 'workoutPaused', atMs: now() })}
    >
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

  const canCompleteSet =
    isLiveState(state) && surface === 'timer' && blockingConfirmation === null
  const completeSetRef = useRef(completeSet)
  useLayoutEffect(() => {
    completeSetRef.current = completeSet
  })

  useEffect(() => {
    if (!canCompleteSet) return

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== ' ' || event.repeat || event.defaultPrevented) return
      if (event.ctrlKey || event.altKey || event.metaKey) return
      if (event.target instanceof Element && event.target.closest(SPACE_OWNERS))
        return
      // The timer stays mounted, hidden, while Settings is open.
      if (frameRef.current?.checkVisibility?.() === false) return

      event.preventDefault()
      completeSetRef.current()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [canCompleteSet])

  const visibleError = blockingConfirmation ? null : error
  const total = formatClock(getActiveDurationMs(state, renderNowMs))

  if (state.status === 'completed') {
    return renderFrame(
      <SaveSuccess
        completedAtMs={completedAtMs}
        controls={setLogTrigger}
        duration={formatClock(getActiveDurationMs(state, state.finishedAtMs))}
        from={savedFrom}
        onStartNewWorkout={() => {
          restoreIdleFocusRef.current = true
          void dispatch({ type: 'completionAcknowledged' })
        }}
        {...(onOpenSavedSession
          ? {
              // Leaving acknowledges the save; doing it here would show
              // the start screen for a moment first.
              onViewSavedSession: () => onOpenSavedSession(state.session.id),
            }
          : {})}
        sessionId={state.session.id}
      />,
    )
  }

  if (state.status === 'finishing') {
    return renderFrame(
      <FinishReview
        completedAtMs={completedAtMs}
        controls={stageControls}
        error={visibleError}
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
          const number = frameRef.current?.querySelector('[data-numeral]')
          if (number) {
            const { top, left } = number.getBoundingClientRect()
            setSavedFrom({ top, left, size: getComputedStyle(number).fontSize })
          }
          const label = globalThis.setTimeout(
            () => setSaving(true),
            SAVING_LABEL_DELAY_MS,
          )
          void dispatch(
            { type: 'sessionSaved' },
            'Unable to save workout. Your workout is still available.',
          ).finally(() => {
            globalThis.clearTimeout(label)
            if (mountedRef.current) setSaving(false)
          })
        }}
        pending={pending}
        saving={saving}
        summary={getFinishReviewSummary(state)}
      />,
    )
  }

  if (state.status === 'idle') {
    const changeRestTarget = (nextMs: number) => {
      try {
        onRestTargetChange?.(nextMs)
        setError(null)
        setAnnouncement(`Rest between sets: ${formatClock(nextMs)}.`)
      } catch {
        setError('Unable to save your rest length. Try again.')
      }
    }

    return renderFrame(
      <TimerStage
        adjustments={
          onRestTargetChange ? (
            <>
              <Button
                disabled={pending || restTargetMs <= MIN_REST_TARGET_MS}
                onClick={() =>
                  changeRestTarget(
                    Math.max(
                      MIN_REST_TARGET_MS,
                      restTargetMs - REST_ADJUSTMENT_MS,
                    ),
                  )
                }
              >
                −10 sec
              </Button>
              <Button
                disabled={pending}
                onClick={() =>
                  changeRestTarget(restTargetMs + REST_ADJUSTMENT_MS)
                }
              >
                +10 sec
              </Button>
            </>
          ) : null
        }
        error={visibleError}
        line="rest between sets"
        numeral={{ time: formatClock(restTargetMs) }}
        numeralRef={idleHeadingRef}
        phase="idle"
        primaryAction={
          <Button
            disabled={pending}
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
        }
      />,
    )
  }

  const restRemains = restTiming !== null && restTiming.remainingMs > 0
  const numeral = restRemains
    ? { time: formatCountdown(restTiming.remainingMs) }
    : { set: upcomingSetNumber }

  if (state.status === 'paused') {
    return renderFrame(
      <TimerStage
        completedAtMs={completedAtMs}
        controls={stageControls}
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
        line="Paused"
        numeral={numeral}
        phase="paused"
        primaryAction={
          <Button
            aria-label="Resume workout"
            disabled={pending}
            onClick={() =>
              void dispatch({ type: 'workoutResumed', atMs: now() })
            }
            variant="primary"
          >
            Resume
          </Button>
        }
        showNextSet
        total={total}
      />,
    )
  }

  const resting = state.status === 'resting'
  const line = !restTiming
    ? 'First set. Go.'
    : restRemains
      ? `then set ${upcomingSetNumber}`
      : `Go. Rest ended ${formatClock(restTiming.overtimeMs)} ago`

  const adjustments = resting ? (
    <>
      <Button
        disabled={pending || restTiming?.targetMs === 0}
        onClick={() =>
          void dispatch({
            type: 'restTargetAdjusted',
            atMs: now(),
            deltaMs: -REST_ADJUSTMENT_MS,
          })
        }
      >
        −10 sec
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
        +10 sec
      </Button>
    </>
  ) : alertActive && latestRow ? (
    <Button
      onClick={() => {
        runtime.stopRestAlert(latestRow.setId)
        completeSetButtonRef.current?.focus()
      }}
    >
      Stop alert
    </Button>
  ) : null

  return renderFrame(
    <TimerStage
      adjustments={adjustments}
      completedAtMs={completedAtMs}
      controls={stageControls}
      error={visibleError}
      footerActions={
        <>
          {pauseAction}
          {finishAction}
        </>
      }
      line={line}
      numeral={numeral}
      numeralRef={liveHeadingRef}
      phase={
        state.status === 'active-set' ? 'active' : resting ? 'rest' : 'overtime'
      }
      primaryAction={
        <Button
          aria-keyshortcuts="Space"
          disabled={pending}
          onClick={completeSet}
          ref={completeSetButtonRef}
          variant="primary"
        >
          Set {upcomingSetNumber} done
          <span aria-hidden="true" data-stage-shortcut>
            Space
          </span>
        </Button>
      }
      showNextSet
      total={total}
    />,
  )
}
