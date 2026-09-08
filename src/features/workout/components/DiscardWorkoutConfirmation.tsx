import { BlockingConfirmation } from '../../../shared/ui'

export type DiscardWorkoutConfirmationProps = Readonly<{
  error?: string | null
  onCancel: () => void
  onConfirm: () => void
  pending?: boolean
}>

export function DiscardWorkoutConfirmation({
  error = null,
  onCancel,
  onConfirm,
  pending = false,
}: DiscardWorkoutConfirmationProps) {
  return (
    <BlockingConfirmation
      confirmLabel="Discard workout"
      description="This permanently removes the active unsaved workout."
      error={error}
      onCancel={onCancel}
      onConfirm={onConfirm}
      pending={pending}
      pendingConfirmLabel="Discarding…"
      title="Discard workout?"
    />
  )
}
