import type { RefObject } from 'react'

import { OverflowMenu } from '../../../shared/ui'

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
  return (
    <OverflowMenu
      disabled={disabled}
      items={[
        {
          label: 'Discard workout',
          onSelect: onDiscardRequested,
          variant: 'destructive',
        },
      ]}
      menuLabel="Workout actions"
      ref={triggerRef}
      triggerLabel="More workout actions"
    />
  )
}
