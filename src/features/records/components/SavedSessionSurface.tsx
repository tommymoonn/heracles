import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'

import { calculateActiveDurationMs } from '../../workout'
import { formatDuration } from '../../../shared/lib/duration'
import { BlockingConfirmation, Button, LucideIcon } from '../../../shared/ui'
import type { SavedSessionDeleter, SavedSessionLoader } from '../recordsData'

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

export type SavedSessionSurfaceProps = Readonly<{
  sessionId: string
  loadSession: SavedSessionLoader
  deleteSession: SavedSessionDeleter
  onBack: () => void
  onDeleted: () => void
  deleteConfirmationRequired?: boolean
  returnToCalendar?: boolean
}>

export function SavedSessionSurface({
  sessionId,
  loadSession,
  deleteSession,
  onBack,
  onDeleted,
  deleteConfirmationRequired = true,
  returnToCalendar = false,
}: SavedSessionSurfaceProps) {
  const [loadState, setLoadState] = useState<LoadState>({ status: 'loading' })
  const [loadAttempt, setLoadAttempt] = useState(0)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [deletePending, setDeletePending] = useState(false)
  const [deleteError, setDeleteError] = useState(false)
  const titleRef = useRef<HTMLHeadingElement>(null)
  const deleteButtonRef = useRef<HTMLButtonElement>(null)
  const restoreDeleteFocusRef = useRef(false)
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    titleRef.current?.focus()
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
    return {
      durationMs: calculateActiveDurationMs(
        session.session,
        session.finishedAtMs,
      ),
      setCount: session.session.sets.length,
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
        <header className="mb-[22px] min-w-0 mobile-down:mb-[13px]">
          <div className="mb-2 flex min-w-0 items-center justify-between gap-3">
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
          </div>
          <h1
            className="text-page mobile-down:text-page-mobile"
            id="saved-session-title"
            ref={titleRef}
            tabIndex={-1}
          >
            Saved session
          </h1>
          {loadState.status === 'loaded' ? (
            <p className="mt-[9px] text-[13px] leading-normal text-muted">
              {fullDate.format(loadState.session.session.startedAtMs)}
            </p>
          ) : null}
        </header>
        {loadState.status === 'loading' ? (
          <p
            className="rounded-control border border-line bg-surface px-6 py-12 text-sm text-muted"
            role="status"
          >
            Loading saved session.
          </p>
        ) : null}
        {loadState.status === 'error' ? (
          <div className="rounded-control border border-line bg-surface px-6 py-12">
            <p className="text-sm" role="alert">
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
          <p
            className="rounded-control border border-line bg-surface px-6 py-12"
            role="alert"
          >
            This saved session is no longer available.
          </p>
        ) : null}
        {loadState.status === 'loaded' && summary ? (
          <div>
            <dl className="flex flex-wrap gap-x-20 gap-y-4 border-t-2 border-text border-b border-line py-[22px] pb-7 mobile-down:gap-x-[34px] compact-down:gap-x-5">
              <div className="flex flex-col">
                <dt className="order-2 mt-[5px] text-[13px] text-muted">
                  Workout duration
                </dt>
                <dd className="order-1 font-mono text-[36px] leading-[1.12] font-semibold tracking-[-0.03em] tabular-nums compact-down:text-[31px]">
                  {formatDuration(summary.durationMs)}
                </dd>
              </div>
              <div className="flex flex-col">
                <dt className="order-2 mt-[5px] text-[13px] text-muted">
                  Completed sets
                </dt>
                <dd className="order-1 font-mono text-[36px] leading-[1.12] font-semibold tracking-[-0.03em] tabular-nums compact-down:text-[31px]">
                  {summary.setCount}
                </dd>
              </div>
            </dl>
            <h2 className="mt-8 mb-3 text-section">Set chronology</h2>
            <div className="overflow-hidden rounded-control border border-line bg-surface forced-colors:border-[CanvasText]">
              <div
                aria-hidden="true"
                className="grid grid-cols-[130px_1fr_1fr] items-center gap-5 border-b border-line bg-raised px-[22px] py-[15px] text-xs font-semibold text-muted tablet-down:grid-cols-[90px_1fr_1fr] mobile-down:hidden"
              >
                <span>Set</span>
                <span>Completed at</span>
                <span>Rest target</span>
              </div>
              <ol aria-label="Saved set timings" className="m-0 list-none p-0">
                {loadState.session.session.sets.map((set) => (
                  <li
                    className="grid min-h-[62px] grid-cols-[130px_1fr_1fr] items-center gap-5 border-b border-line px-[22px] py-[15px] last:border-b-0 tablet-down:grid-cols-[90px_1fr_1fr] mobile-down:grid-cols-[70px_1fr_1fr] mobile-down:gap-2 mobile-down:px-[14px] mobile-down:py-[13px] compact-down:grid-cols-[50px_1fr_1fr]"
                    key={set.id}
                  >
                    <strong className="text-[13px] font-semibold">
                      Set {set.setNumber}
                    </strong>
                    <div>
                      <span className="mb-[3px] hidden text-[11px] text-muted mobile-down:block">
                        Completed at
                      </span>
                      <span className="block font-mono text-[15px] font-semibold tabular-nums mobile-down:text-[13px]">
                        {formatDuration(set.activeElapsedAtCompletionMs)}
                      </span>
                    </div>
                    <div>
                      <span className="mb-[3px] hidden text-[11px] text-muted mobile-down:block">
                        Rest target
                      </span>
                      <span className="block font-mono text-[15px] font-semibold tabular-nums mobile-down:text-[13px]">
                        {formatDuration(set.restTargetMs)}
                      </span>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
            <p className="mt-[19px] text-[13px] leading-relaxed text-muted">
              Times are relative to the start of this workout. Rest targets are
              planned durations, not measured rest.
            </p>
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
