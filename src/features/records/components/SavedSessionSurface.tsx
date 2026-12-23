import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'

import { calculateActiveDurationMs } from '../../workout'
import { formatClock } from '../../../shared/lib/duration'
import { BlockingConfirmation, Button, LucideIcon } from '../../../shared/ui'
import { SetTally } from '../../workout/components/SetTally'
import { describeSetPace } from '../model/setPace'
import type { SavedSessionDeleter, SavedSessionLoader } from '../recordsData'
import './records.css'

type LoadState =
  | Readonly<{ status: 'loading' }>
  | Readonly<{ status: 'error' }>
  | Readonly<{ status: 'missing' }>
  | Readonly<{
      status: 'loaded'
      session: NonNullable<Awaited<ReturnType<SavedSessionLoader>>>
    }>

const fullDate = new Intl.DateTimeFormat(undefined, {
  weekday: 'long',
  month: 'long',
  day: 'numeric',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
})

/** Longer figures step down in size so every one spans the same width. */
function figureScale(figure: string) {
  return figure.length <= 4 ? 'short' : figure.length === 5 ? 'medium' : 'long'
}

export type SavedSessionSurfaceProps = Readonly<{
  sessionId: string
  loadSession: SavedSessionLoader
  /** Shown at once while the session is read again. */
  cachedSession?: Awaited<ReturnType<SavedSessionLoader>>
  deleteSession: SavedSessionDeleter
  onBack: () => void
  onDeleted: () => void
  deleteConfirmationRequired?: boolean
  returnToCalendar?: boolean
}>

export function SavedSessionSurface({
  sessionId,
  loadSession,
  cachedSession = null,
  deleteSession,
  onBack,
  onDeleted,
  deleteConfirmationRequired = true,
  returnToCalendar = false,
}: SavedSessionSurfaceProps) {
  const [loadState, setLoadState] = useState<LoadState>(() =>
    cachedSession
      ? { status: 'loaded', session: cachedSession }
      : { status: 'loading' },
  )
  const [loadAttempt, setLoadAttempt] = useState(0)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [deletePending, setDeletePending] = useState(false)
  const [deleteError, setDeleteError] = useState(false)
  const titleRef = useRef<HTMLHeadingElement>(null)
  const deleteButtonRef = useRef<HTMLButtonElement>(null)
  const restoreDeleteFocusRef = useRef(false)
  const mountedRef = useRef(true)

  useLayoutEffect(() => {
    titleRef.current?.focus({ preventScroll: true })
    window.scrollTo(0, 0)
  }, [])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  useLayoutEffect(() => {
    if (confirmingDelete || !restoreDeleteFocusRef.current) return

    restoreDeleteFocusRef.current = false
    deleteButtonRef.current?.focus()
  }, [confirmingDelete])

  useEffect(() => {
    let active = true
    void loadSession(sessionId).then(
      (session) => {
        if (active)
          setLoadState(
            session ? { status: 'loaded', session } : { status: 'missing' },
          )
      },
      () => {
        if (active) setLoadState({ status: 'error' })
      },
    )
    return () => {
      active = false
    }
  }, [loadAttempt, loadSession, sessionId])

  const summary = useMemo(() => {
    if (loadState.status !== 'loaded') return null
    const { session } = loadState
    const completedAtMs = session.session.sets.map(
      (set) => set.activeElapsedAtCompletionMs,
    )
    return {
      duration: formatClock(
        calculateActiveDurationMs(session.session, session.finishedAtMs),
      ),
      completedAtMs,
      pace: describeSetPace(completedAtMs),
    }
  }, [loadState])

  const performDelete = () => {
    setDeletePending(true)
    setDeleteError(false)
    void deleteSession(sessionId).then(
      () => {
        if (mountedRef.current) onDeleted()
      },
      () => {
        if (mountedRef.current) {
          setDeletePending(false)
          setDeleteError(true)
        }
      },
    )
  }
  const requestDelete = () => {
    if (deleteConfirmationRequired) setConfirmingDelete(true)
    else performDelete()
  }
  const deleteErrorMessage = deleteError
    ? 'Unable to delete this saved session. Try again.'
    : null

  return (
    <>
      <section
        aria-labelledby="saved-session-title"
        className="min-w-0"
        data-session-id={sessionId}
      >
        <header data-page-top>
          <Button
            aria-label={`Back to ${returnToCalendar ? 'Calendar' : 'Records'}`}
            className="-ml-[11px]"
            onClick={onBack}
            size="small"
            variant="quiet"
          >
            <LucideIcon name="arrow-left" size={16} /> Back to{' '}
            {returnToCalendar ? 'Calendar' : 'Records'}
          </Button>
          <h1
            className="sr-only"
            id="saved-session-title"
            ref={titleRef}
            tabIndex={-1}
          >
            Saved session
          </h1>
          {loadState.status === 'loaded' ? (
            <Button
              disabled={deletePending}
              onClick={requestDelete}
              ref={deleteButtonRef}
              size="small"
              variant="danger"
            >
              Delete session
            </Button>
          ) : null}
        </header>
        {loadState.status === 'loading' ? (
          <p className="py-6 text-sm text-muted" data-loading role="status">
            Loading saved session.
          </p>
        ) : null}
        {loadState.status === 'error' ? (
          <div className="py-6">
            <p className="text-[15px]" role="alert">
              Unable to load this saved session.
            </p>
            <Button
              className="mt-4"
              onClick={() => {
                setLoadState({ status: 'loading' })
                setLoadAttempt((attempt) => attempt + 1)
              }}
            >
              Retry
            </Button>
          </div>
        ) : null}
        {loadState.status === 'missing' ? (
          <p className="py-6" role="alert">
            This saved session is no longer available.
          </p>
        ) : null}
        {loadState.status === 'loaded' && summary ? (
          <div data-saved-session>
            <div data-saved-summary>
              <p
                data-figure-scale={figureScale(summary.duration)}
                data-saved-figure
              >
                <span className="sr-only">Workout duration </span>
                {summary.duration}
              </p>
              <p data-saved-line>
                {summary.completedAtMs.length === 0
                  ? 'No sets'
                  : `${summary.completedAtMs.length} ${summary.completedAtMs.length === 1 ? 'set' : 'sets'}`}
              </p>
              <p className="mt-1 text-[15px] text-muted">
                {fullDate.format(loadState.session.session.startedAtMs)}
              </p>
              {summary.completedAtMs.length > 0 ? (
                <div data-saved-tally>
                  <SetTally completedAtMs={summary.completedAtMs} />
                </div>
              ) : null}
              {summary.pace ? (
                <p className="mt-6 max-w-[44ch] text-[15px] leading-relaxed">
                  {summary.pace}
                </p>
              ) : null}
            </div>
            {summary.completedAtMs.length > 0 ? (
              <div data-saved-sets>
                <h2 className="sr-only">Sets</h2>
                <div aria-hidden="true" data-set-columns>
                  <span>Set</span>
                  <span>Completed at</span>
                  <span>Rest target</span>
                </div>
                <ol aria-label="Saved set timings" className="list-none">
                  {loadState.session.session.sets.map((set) => (
                    <li key={set.id}>
                      <strong className="font-semibold">
                        <span className="sr-only">Set </span>
                        {set.setNumber}
                      </strong>
                      <span>
                        <span className="sr-only">Completed at </span>
                        <span>
                          {formatClock(set.activeElapsedAtCompletionMs)}
                        </span>
                      </span>
                      <span>
                        <span className="sr-only">Rest target </span>
                        <span>{formatClock(set.restTargetMs)}</span>
                      </span>
                    </li>
                  ))}
                </ol>
                <p className="border-t border-line pt-4 text-[13px] leading-relaxed text-muted">
                  Times are relative to the start of this workout. Rest targets
                  are planned durations, not measured rest.
                </p>
              </div>
            ) : null}
          </div>
        ) : null}
        {deleteErrorMessage && !confirmingDelete ? (
          <p className="mt-4 text-sm text-danger" role="alert">
            {deleteErrorMessage}
          </p>
        ) : null}
      </section>
      {confirmingDelete ? (
        <BlockingConfirmation
          confirmLabel="Delete session"
          description="This permanently removes this completed session from Records."
          error={deleteErrorMessage}
          onCancel={() => {
            restoreDeleteFocusRef.current = true
            setDeleteError(false)
            setConfirmingDelete(false)
          }}
          onConfirm={performDelete}
          pending={deletePending}
          pendingConfirmLabel="Deleting…"
          title="Delete saved session?"
        />
      ) : null}
    </>
  )
}
