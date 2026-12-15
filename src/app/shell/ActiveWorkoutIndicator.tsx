import { Tip } from '../../shared/ui'

export type ActiveWorkoutPresentation = Readonly<{
  desktopText: string
  mobileText: string
  accessibleLabel: string
}>

export type ActiveWorkoutIndicatorProps = Readonly<{
  status: ActiveWorkoutPresentation | null
  disabled: boolean
  returnToTimerEnabled: boolean
  onReturnToTimer: () => void
}>

export function ActiveWorkoutIndicator({
  status,
  disabled,
  returnToTimerEnabled,
  onReturnToTimer,
}: ActiveWorkoutIndicatorProps) {
  const content = status ? (
    <>
      <span
        aria-hidden="true"
        className="size-[7px] flex-none rounded-full bg-current"
      />
      <span className="min-w-0 truncate font-mono">{status.desktopText}</span>
    </>
  ) : (
    <span aria-hidden="true" className="invisible text-[12px] font-bold">
      Active 00:00
    </span>
  )

  return (
    <div className="flex w-[174px] min-w-[174px] items-center justify-end overflow-hidden whitespace-nowrap font-mono tabular-nums wide-down:w-[150px] wide-down:min-w-[150px] mobile-down:hidden">
      {status && returnToTimerEnabled ? (
        <Tip
          label={
            <>
              {status.desktopText}
              <span className="text-muted"> · Return to timer</span>
            </>
          }
        >
          <button
            aria-label={status.accessibleLabel}
            className="inline-flex w-full min-w-0 items-center justify-end gap-2 border-0 bg-transparent p-0 text-right text-[12px] font-bold text-warn transition-colors duration-[130ms] hover:text-text focus-visible:outline-2 focus-visible:outline-focus focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-[0.48] motion-reduce:transition-none"
            disabled={disabled}
            onClick={onReturnToTimer}
            type="button"
          >
            {content}
          </button>
        </Tip>
      ) : status ? (
        <span className="inline-flex w-full min-w-0 items-center justify-end gap-2 text-right text-[12px] font-bold text-warn">
          {content}
        </span>
      ) : (
        content
      )}
    </div>
  )
}
