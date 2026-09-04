import { useEffect, useRef, useState, type RefObject } from 'react'

import { IconButton } from '../../../shared/ui'

import './WorkoutActionsMenu.css'

export type WorkoutActionsMenuProps = Readonly<{
  disabled?: boolean
  onDiscardRequested: () => void
  triggerRef: RefObject<HTMLButtonElement | null>
}>

export function WorkoutActionsMenu({
  disabled = false,
  onDiscardRequested,
  triggerRef,
}: WorkoutActionsMenuProps) {
  const [open, setOpen] = useState(false)
  const discardRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (open) {
      discardRef.current?.focus()
    }
  }, [open])

  const closeAndRestoreFocus = () => {
    triggerRef.current?.focus()
    setOpen(false)
  }

  return (
    <div className="workout-actions">
      <IconButton
        aria-expanded={open}
        aria-haspopup="menu"
        disabled={disabled}
        label="More workout actions"
        onClick={() => setOpen((current) => !current)}
        ref={triggerRef}
      >
        ⋯
      </IconButton>
      {open ? (
        <div
          aria-label="Workout actions"
          className="workout-actions__menu"
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault()
              closeAndRestoreFocus()
            }
          }}
          role="menu"
        >
          <button
            className="workout-actions__discard"
            onClick={() => {
              setOpen(false)
              onDiscardRequested()
            }}
            ref={discardRef}
            role="menuitem"
            type="button"
          >
            Discard workout
          </button>
        </div>
      ) : null}
    </div>
  )
}
