import type { ReactNode, Ref } from 'react'

export type TimerStagePhase =
  'idle' | 'active' | 'rest' | 'overtime' | 'paused' | 'finishing' | 'saved'

export type TimerStageProps = Readonly<{
  phase: TimerStagePhase
  status: string
  setContext?: string
  context: string
  clock: string
  title: string
  caption?: string
  elapsed: string
  completedSets: number
  restTarget: string
  controls?: ReactNode
  adjustments?: ReactNode
  primaryAction: ReactNode
  footerActions: ReactNode
  error?: string | null
  clockRef?: Ref<HTMLHeadingElement>
  titleRef?: Ref<HTMLHeadingElement>
  titleId?: string
  titleAsHeading?: boolean
  idle?: boolean
}>

const stageClasses = [
  'grid h-[548px] min-w-0 grid-rows-[43px_minmax(0,1fr)_64px_44px_56px_40px] gap-y-[10px] px-[30px] pt-[26px] pb-[22px]',
  'wide-down:px-[22px]',
  'mobile-down:h-[clamp(405px,calc(100dvh-194px),540px)] mobile-down:grid-rows-[40px_minmax(0,1fr)_52px_42px_52px_38px] mobile-down:gap-y-2 mobile-down:px-[15px] mobile-down:pt-[15px] mobile-down:pb-[14px]',
  'compact-down:min-h-[382px] compact-down:grid-rows-[40px_minmax(0,1fr)_52px_auto_50px_38px] compact-down:gap-y-[5px] compact-down:px-3',
  'short-mobile:h-[clamp(356px,calc(100dvh-190px),470px)] short-mobile:grid-rows-[30px_minmax(0,1fr)_48px_38px_48px_34px] short-mobile:gap-y-[5px] short-mobile:pt-[10px] short-mobile:pb-[10px]',
  'short-tablet:h-auto short-tablet:min-h-[440px] short-tablet:grid-rows-[40px_minmax(175px,1fr)_40px_42px_52px_40px]',
  'short-desktop:h-auto short-desktop:min-h-[552px] short-desktop:grid-rows-[43px_minmax(206px,1fr)_64px_44px_56px_40px]',
].join(' ')

const clockClasses = [
  'mt-3 mb-1 max-w-full whitespace-nowrap text-clock font-semibold tabular-nums lining-nums',
  'mobile-down:mt-[7px] mobile-down:mb-[2px] mobile-down:text-clock-mobile',
  'compact-down:mt-[5px] compact-down:mb-0 compact-down:text-[52px] compact-down:leading-none',
  'short-mobile:text-[clamp(50px,13vw,68px)]',
].join(' ')

export function TimerStage({
  phase,
  status,
  setContext,
  context,
  clock,
  title,
  caption,
  elapsed,
  completedSets,
  restTarget,
  controls,
  adjustments,
  primaryAction,
  footerActions,
  error,
  clockRef,
  titleRef,
  titleId,
  titleAsHeading = false,
  idle = false,
}: TimerStageProps) {
  const warning = phase === 'rest' || phase === 'overtime' || phase === 'paused'

  return (
    <section
      aria-label="Workout timer"
      className={`${stageClasses} w-full`}
      data-phase={phase}
      data-timer-stage
    >
      <div className="flex min-w-0 items-start justify-between gap-2 mobile-down:min-h-10 mobile-down:items-center">
        <div className="flex min-w-0 items-center gap-[7px] text-xs font-bold uppercase tracking-[0.07em] text-muted mobile-down:max-w-[58%] mobile-down:tracking-[0.025em] compact-down:max-w-[55%] compact-down:tracking-normal forced-colors:text-[CanvasText]">
          <span
            aria-hidden="true"
            data-status-indicator
            className={`inline-block size-[7px] shrink-0 rounded-full ${phase === 'saved' ? 'bg-success' : warning ? 'bg-warn' : 'bg-text'} forced-colors:[forced-color-adjust:none] forced-colors:bg-[CanvasText]`}
          />
          <span>{status}</span>
          {setContext ? (
            <span className="truncate font-medium text-subtle forced-colors:text-[CanvasText]">
              {setContext}
            </span>
          ) : null}
        </div>
        <div className="flex flex-none items-center gap-[6px] compact-down:gap-0">
          {controls}
        </div>
      </div>

      <div className="flex min-h-0 flex-col items-center justify-center px-2 py-1 text-center mobile-down:px-0 mobile-down:py-0">
        <p className="min-h-[18px] text-compact font-bold leading-[1.4] tracking-[0.085em] text-muted mobile-down:tracking-[0.06em] forced-colors:text-[CanvasText]">
          {context}
        </p>
        <h2
          className={`${clockClasses} ${phase === 'overtime' ? 'text-warn' : 'text-text'}`}
          data-timer-clock
          ref={clockRef}
          tabIndex={-1}
        >
          {clock}
        </h2>
        {titleAsHeading ? (
          <h2
            id={titleId}
            className="mt-[5px] text-state text-text text-balance outline-none mobile-down:text-lg short-mobile:text-base"
            ref={titleRef}
            tabIndex={titleRef ? -1 : undefined}
          >
            {title}
          </h2>
        ) : (
          <p className="mt-[5px] text-state text-text text-balance mobile-down:text-lg short-mobile:text-base">
            {title}
          </p>
        )}
        {error || caption ? (
          <p
            className={`mt-2 max-w-[48ch] text-[14px] leading-[1.55] text-pretty mobile-down:mt-[5px] mobile-down:text-[13px] mobile-down:leading-[1.45] short-mobile:mt-[3px] short-mobile:text-xs ${error ? 'text-danger' : 'text-muted'}`}
            role={error ? 'alert' : phase === 'saved' ? 'status' : undefined}
          >
            {error ?? caption}
          </p>
        ) : null}
      </div>

      <div
        aria-label={idle ? 'Session setup' : 'Session summary'}
        className={`grid min-w-0 items-center gap-2 border-t border-line ${idle ? 'grid-cols-1' : 'grid-cols-3'}`}
        role="group"
      >
        {idle ? (
          <div className="flex min-w-0 items-center justify-center gap-3 text-center">
            <span className="text-overline uppercase text-muted">
              Rest target
            </span>
            <strong className="text-[17px] font-semibold leading-[1.2] tabular-nums">
              {restTarget}
            </strong>
          </div>
        ) : (
          <>
            <Metric label="Completed" value={String(completedSets)} />
            <Metric label="Elapsed" value={elapsed} />
            <Metric label="Rest target" value={restTarget} />
          </>
        )}
      </div>

      <div className="flex min-w-0 flex-wrap items-center justify-center gap-2 compact-down:gap-1">
        {adjustments ?? (
          <span aria-hidden="true" className="text-xs text-subtle">
            &nbsp;
          </span>
        )}
      </div>

      <div className="min-w-0 [&>[data-ui=button]]:h-14 [&>[data-ui=button]]:w-full mobile-down:[&>[data-ui=button]]:h-[52px] compact-down:[&>[data-ui=button]]:h-[50px] short-mobile:[&>[data-ui=button]]:h-12">
        {primaryAction}
      </div>

      <div className="grid min-w-0 grid-cols-2 items-center gap-2 [&>[data-ui=button]]:h-[38px] [&>[data-ui=button]]:min-h-0 [&>[data-ui=button]]:min-w-0 [&>[data-ui=button]]:px-2 [&>[data-ui=button]]:text-[13px] [&>[data-ui=button]:only-child]:col-span-2 mobile-down:[&>[data-ui=button]]:h-9 mobile-down:[&>[data-ui=button]]:text-xs short-mobile:[&>[data-ui=button]]:h-[33px]">
        {footerActions}
      </div>
    </section>
  )
}

function Metric({ label, value }: Readonly<{ label: string; value: string }>) {
  return (
    <div className="flex min-w-0 flex-col items-center gap-1 text-center">
      <span className="text-overline leading-[1.4] uppercase tracking-[0.12em] text-muted mobile-down:text-xs mobile-down:tracking-normal">
        {label}
      </span>
      <strong className="text-[16px] font-semibold leading-[1.2] tabular-nums lining-nums mobile-down:text-[14px] compact-down:text-[13px]">
        {value}
      </strong>
    </div>
  )
}
