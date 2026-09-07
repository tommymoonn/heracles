import { useEffect, useMemo, useRef, useState } from 'react'

import { calculateActiveDurationMs } from '../../workout'
import { formatDuration } from '../../../shared/lib/duration'
import { Button, IconButton } from '../../../shared/ui'
import type { SavedSessionDeleter, SavedSessionLoader } from '../recordsData'

import './SavedSessionSurface.css'

type LoadState =
  | Readonly<{ status: 'loading' }>
  | Readonly<{ status: 'error' }>
  | Readonly<{ status: 'missing' }>
  | Readonly<{
      status: 'loaded'
      session: NonNullable<Awaited<ReturnType<SavedSessionLoader>>>
    }>

export type SavedSessionSurfaceProps = Readonly<{
  sessionId: string
  loadSession: SavedSessionLoader
  deleteSession: SavedSessionDeleter
  onBack: () => void
  onDeleted: () => void
  deleteConfirmationRequired?: boolean
}>

export function SavedSessionSurface({
  sessionId,
  loadSession,
  deleteSession,
  onBack,
  onDeleted,
  deleteConfirmationRequired = true,
}: SavedSessionSurfaceProps) {
  const [loadState, setLoadState] = useState<LoadState>({ status: 'loading' })
  const [loadAttempt, setLoadAttempt] = useState(0)
  const [menuOpen, setMenuOpen] = useState(false)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [deletePending, setDeletePending] = useState(false)
  const [deleteError, setDeleteError] = useState(false)
  const titleRef = useRef<HTMLHeadingElement>(null)
  const actionTriggerRef = useRef<HTMLButtonElement>(null)
  const deleteMenuItemRef = useRef<HTMLButtonElement>(null)
  const confirmationTitleRef = useRef<HTMLHeadingElement>(null)
  const mountedRef = useRef(true)

  useEffect(() => {
    titleRef.current?.focus()
    return () => {
      mountedRef.current = false
    }
  }, [])

  useEffect(() => {
    let active = true

    void loadSession(sessionId).then(
      (session) => {
        if (active) {
          setLoadState(
            session ? { status: 'loaded', session } : { status: 'missing' },
          )
        }
      },
      () => {
        if (active) setLoadState({ status: 'error' })
      },
    )

    return () => {
      active = false
    }
  }, [loadAttempt, loadSession, sessionId])

  useEffect(() => {
    if (menuOpen) deleteMenuItemRef.current?.focus()
  }, [menuOpen])

  useEffect(() => {
    if (confirmingDelete) confirmationTitleRef.current?.focus()
  }, [confirmingDelete])

  const summary = useMemo(() => {
    if (loadState.status !== 'loaded') return null
    const { session } = loadState
    return {
      workoutDurationMs: calculateActiveDurationMs(
        session.session,
        session.finishedAtMs,
      ),
      setCount: session.session.sets.length,
      totalRestIntervalMs: session.session.sets.reduce(
        (total, set) => total + (set.restIntervalMs ?? 0),
        0,
      ),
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

  const deleteFailure = deleteError ? (
    <p className="saved-session-confirmation__error" role="alert">
      Unable to delete this saved session. Try again.
    </p>
  ) : null

  if (confirmingDelete) {
    return (
      <section
        aria-busy={deletePending}
        aria-labelledby="delete-saved-session-title"
        className="saved-session-confirmation"
        data-app-blocking-surface
      >
        <h1
          id="delete-saved-session-title"
          ref={confirmationTitleRef}
          tabIndex={-1}
        >
          Delete saved session?
        </h1>
        <p className="saved-session-confirmation__description">
          This permanently removes this completed session from Records.
        </p>
        <div className="saved-session-confirmation__actions">
          <Button
            disabled={deletePending}
            fullWidth
            onClick={performDelete}
            variant="destructive"
          >
            {deletePending ? 'Deleting…' : 'Delete session'}
          </Button>
          <Button
            disabled={deletePending}
            fullWidth
            onClick={() => {
              setDeleteError(false)
              setConfirmingDelete(false)
              requestAnimationFrame(() => actionTriggerRef.current?.focus())
            }}
          >
            Cancel
          </Button>
        </div>
        {deleteFailure}
      </section>
    )
  }

  return (
    <section
      aria-labelledby="saved-session-title"
      className="saved-session-surface"
      data-session-id={sessionId}
    >
      <header className="saved-session-surface__header">
        <div className="saved-session-surface__identity">
          <p className="saved-session-surface__eyebrow">Records</p>
          <h1 id="saved-session-title" ref={titleRef} tabIndex={-1}>
            Saved session
          </h1>
        </div>
        <IconButton
          className="saved-session-surface__back"
          label="Back to Records"
          onClick={onBack}
        >
          ←
        </IconButton>
        {loadState.status === 'loaded' ? (
          <div className="saved-session-actions">
            <IconButton
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              disabled={deletePending}
              label="More session actions"
              onClick={() => setMenuOpen((open) => !open)}
              ref={actionTriggerRef}
            >
              ⋯
            </IconButton>
            {menuOpen ? (
              <div
                aria-label="Saved session actions"
                className="saved-session-actions__menu"
                onKeyDown={(event) => {
                  if (event.key === 'Escape') {
                    event.preventDefault()
                    setMenuOpen(false)
                    actionTriggerRef.current?.focus()
                  }
                }}
                role="menu"
              >
                <button
                  className="saved-session-actions__delete"
                  onClick={() => {
                    setMenuOpen(false)
                    if (deleteConfirmationRequired) {
                      setConfirmingDelete(true)
                    } else {
                      performDelete()
                    }
                  }}
                  ref={deleteMenuItemRef}
                  role="menuitem"
                  type="button"
                >
                  Delete session
                </button>
              </div>
            ) : null}
          </div>
        ) : null}
      </header>

      {loadState.status === 'loading' ? (
        <p className="saved-session-surface__status" role="status">
          Loading saved session.
        </p>
      ) : null}
      {loadState.status === 'error' ? (
        <div className="saved-session-surface__status">
          <p role="alert">Unable to load this saved session.</p>
          <Button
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
        <div className="saved-session-surface__status">
          <p role="alert">This saved session is no longer available.</p>
        </div>
      ) : null}

      {loadState.status === 'loaded' && summary ? (
        <>
          <dl className="saved-session-summary">
            <div>
              <dt>Workout</dt>
              <dd>{formatDuration(summary.workoutDurationMs)}</dd>
            </div>
            <div>
              <dt>Sets</dt>
              <dd>{summary.setCount}</dd>
            </div>
            <div>
              <dt>Rest intervals</dt>
              <dd>{formatDuration(summary.totalRestIntervalMs)}</dd>
            </div>
          </dl>
          <ol className="saved-session-sets" aria-label="Saved set timings">
            {loadState.session.session.sets.map((set) => (
              <li className="saved-session-set" key={set.id}>
                <strong>Set {set.setNumber}</strong>
                <dl>
                  <div>
                    <dt>Completed</dt>
                    <dd>{formatDuration(set.activeElapsedAtCompletionMs)}</dd>
                  </div>
                  <div>
                    <dt>Rest interval</dt>
                    <dd>
                      {set.restIntervalMs === null
                        ? '—'
                        : formatDuration(set.restIntervalMs)}
                    </dd>
                  </div>
                </dl>
              </li>
            ))}
          </ol>
        </>
      ) : null}

      {deleteFailure}
    </section>
  )
}
