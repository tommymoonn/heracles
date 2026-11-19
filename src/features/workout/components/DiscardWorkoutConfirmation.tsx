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
      description="The unfinished workout and its set log will be lost."
      error={error}
      onCancel={onCancel}
      onConfirm={onConfirm}
      pending={pending}
      pendingConfirmLabel="Discarding…"
      title="Discard workout?"
    />
  )
}
