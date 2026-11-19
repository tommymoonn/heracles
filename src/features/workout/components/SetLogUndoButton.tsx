import type { Ref } from 'react'

import { IconButton, LucideIcon } from '../../../shared/ui'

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
      <LucideIcon name="undo-2" size={20} />
    </IconButton>
  )
}
