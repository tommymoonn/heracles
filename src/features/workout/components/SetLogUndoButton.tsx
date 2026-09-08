import type { Ref } from 'react'

import { IconButton } from '../../../shared/ui'

export type SetLogUndoButtonProps = Readonly<{
  className: string
  disabled?: boolean
  onUndoRequested: (setId: string) => void
  setId: string
  setNumber: number
  triggerRef?: Ref<HTMLButtonElement> | undefined
}>

export function SetLogUndoButton({
  className,
  disabled = false,
  onUndoRequested,
  setId,
  setNumber,
  triggerRef,
}: SetLogUndoButtonProps) {
  const label = `Undo Set ${setNumber} completion`

  return (
    <IconButton
      className={className}
      disabled={disabled}
      label={label}
      onClick={() => onUndoRequested(setId)}
      ref={triggerRef}
      title={label}
    >
      <svg
        fill="none"
        height="20"
        viewBox="0 0 24 24"
        width="20"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M3 12a9 9 0 1 0 3-6.7L3 8"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="1.5"
        />
        <path
          d="M3 3v5h5"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="1.5"
        />
      </svg>
    </IconButton>
  )
}
