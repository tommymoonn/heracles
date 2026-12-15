import { Fragment, type ReactNode, type Ref } from 'react'

import { TooltipGroup, TruncatedText } from '../../../shared/ui'

export type TimerStagePhase =
  'idle' | 'active' | 'rest' | 'overtime' | 'paused' | 'finishing' | 'saved'

/** Remaining share of the rest target, or `over` once the target passed. */
export type RestProgress = Readonly<{ ratio: number; over: boolean }>

export type TimerStageProps = Readonly<{
  phase: TimerStagePhase
  status: string
  setContext?: string
  context: string
  clock: string
  title?: string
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
  restProgress?: RestProgress | null
  celebrate?: boolean
}>

/**
 * Visual-only clock: a lighter colon, pulled in from its full monospaced
 * cell, so minutes and seconds read as two groups. The caller hides this
 * from assistive technology and provides the readable time separately.
 */
function ClockText({ value }: Readonly<{ value: string }>) {
  const parts = value.split(':')
  return parts.map((part, index) => (
    <Fragment key={index}>
      {index > 0 ? (
        <span className="-mx-[0.14em] inline-block font-medium opacity-45">
          :
        </span>
      ) : null}
      {part}
    </Fragment>
  ))
}

function RestProgressBar({ progress }: Readonly<{ progress: RestProgress }>) {
  return (
    <div
      aria-hidden="true"
      className="absolute inset-x-0 top-0 h-[3px] overflow-hidden rounded-t-[3px] bg-line/80 mobile-down:h-1 mobile-down:rounded-none forced-colors:hidden"
      data-rest-progress
    >
      <div
        className={`h-full origin-left ${
          progress.over
            ? 'bg-warn transition-[transform,background-color] duration-300 ease-out'
            : // Constant motion: linear, retargeted on every display tick.
              'bg-text transition-[transform,background-color] duration-1000 ease-linear'
        }`}
        data-over={progress.over ? '' : undefined}
        style={{
          transform: `scaleX(${progress.over ? 1 : Math.min(1, Math.max(0, progress.ratio))})`,
        }}
      />
    </div>
  )
}

function SavedMark() {
  return (
    <svg
      aria-hidden="true"
      // Out of flow, so the celebration never moves the clock.
      className="absolute bottom-full left-1/2 mb-4 -translate-x-1/2 text-success mobile-down:mb-3"
      data-saved-ring
      height="44"
      viewBox="0 0 44 44"
      width="44"
    >
      <circle
        cx="22"
        cy="22"
        r="21"
        style={{ fill: 'color-mix(in srgb, currentColor 16%, transparent)' }}
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <path
        d="M14 22.5l5.5 5.5L30 17"
        data-saved-check
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2.5"
      />
    </svg>
  )
}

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
  restProgress = null,
  celebrate = false,
}: TimerStageProps) {
  const warning = phase === 'rest' || phase === 'overtime' || phase === 'paused'

  return (
    <section
      aria-label="Workout timer"
      // Every phase reserves the same rows, so the stage's natural height is
      // identical across phases and the clock never moves. The minimum only
      // adds breathing room where there is height to spare; short viewports
      // compact instead, so the primary action stays above the fold.
      // svh (not dvh) keeps the height still while mobile toolbars move.
      className="relative flex min-h-[640px] w-full min-w-0 flex-col px-[30px] pt-6 pb-6 wide-down:px-[22px] mobile-down:min-h-[calc(100svh-54px-90px-env(safe-area-inset-bottom))] mobile-down:px-0 mobile-down:pt-3 mobile-down:pb-4 short-desktop:min-h-0 short-desktop:pt-4 short-desktop:pb-4 short-tablet:min-h-0 short-mobile:pt-1 short-mobile:pb-3"
      data-phase={phase}
      data-timer-stage
    >
      {restProgress ? <RestProgressBar progress={restProgress} /> : null}

      <div className="flex min-h-10 min-w-0 items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-[7px] text-xs font-bold tracking-[0.07em] text-muted uppercase mobile-down:max-w-[62%] mobile-down:tracking-[0.04em] compact-down:tracking-normal forced-colors:text-[CanvasText]">
          <span
            aria-hidden="true"
            data-status-indicator
            className={`inline-block size-[7px] shrink-0 rounded-full transition-colors duration-200 ${phase === 'saved' ? 'bg-success' : warning ? 'bg-warn' : 'bg-text'} forced-colors:[forced-color-adjust:none] forced-colors:bg-[CanvasText]`}
          />
          <span>{status}</span>
          {setContext ? (
            <TruncatedText className="font-medium text-subtle forced-colors:text-[CanvasText]">
              {setContext}
            </TruncatedText>
          ) : null}
        </div>
        <div className="flex flex-none items-center gap-[6px] compact-down:gap-0">
          {/* Side by side, so their tooltips share one popup that slides. */}
          <TooltipGroup side="bottom">{controls}</TooltipGroup>
        </div>
      </div>

      <div
        className="flex min-h-0 flex-1 flex-col items-center justify-center py-8 text-center mobile-down:py-6 short-desktop:py-3 short-tablet:py-2 short-mobile:py-2"
        data-stage-center
      >
        <p className="relative text-compact font-bold leading-[1.4] tracking-[0.1em] text-muted mobile-down:tracking-[0.08em] forced-colors:text-[CanvasText]">
          {celebrate ? <SavedMark /> : null}
          {context}
        </p>
        <h2
          className={`mt-3 max-w-full font-mono text-clock whitespace-nowrap tabular-nums transition-colors duration-200 mobile-down:mt-2 mobile-down:text-clock-mobile short-desktop:text-[clamp(56px,13vh,104px)] short-tablet:text-[clamp(56px,13vh,104px)] short-mobile:text-[min(20vw,15svh)] ${phase === 'overtime' ? 'text-warn' : phase === 'idle' ? 'text-subtle' : 'text-text'}`}
          data-timer-clock
          ref={clockRef}
          tabIndex={-1}
        >
          {/* One readable copy; the visual cells and colon are hidden so no
              reader announces the time in fragments. */}
          <span className="sr-only">{clock}</span>
          <span aria-hidden="true">
            <ClockText value={clock} />
          </span>
        </h2>
        {title ? (
          titleAsHeading ? (
            <h2
              id={titleId}
              className="mt-4 text-state text-text text-balance outline-none mobile-down:mt-3 mobile-down:text-lg short-mobile:text-base"
              ref={titleRef}
              tabIndex={titleRef ? -1 : undefined}
            >
              {title}
            </h2>
          ) : (
            <p className="mt-4 text-state text-text text-balance mobile-down:mt-3 mobile-down:text-lg short-mobile:text-base">
              {title}
            </p>
          )
        ) : (
          // Holds the title line so the clock stays put when a titled phase
          // follows (Start moves idle to "Set in progress").
          <p
            aria-hidden="true"
            className="invisible mt-4 text-state mobile-down:mt-3 mobile-down:text-lg short-mobile:text-base"
          >
            &nbsp;
          </p>
        )}
        {error || caption ? (
          <p
            className={`mt-2 min-h-[1lh] max-w-[48ch] text-[14px] leading-[1.55] text-pretty mobile-down:text-[13px] mobile-down:leading-[1.45] short-mobile:text-xs ${error ? 'text-danger' : 'text-muted'}`}
            role={error ? 'alert' : phase === 'saved' ? 'status' : undefined}
          >
            {error ?? caption}
          </p>
        ) : (
          // One caption line is always reserved, so Finish and Save do not
          // move the clock when their caption appears.
          <p
            aria-hidden="true"
            className="invisible mt-2 text-[14px] leading-[1.55] mobile-down:text-[13px] mobile-down:leading-[1.45] short-mobile:text-xs"
          >
            &nbsp;
          </p>
        )}
      </div>

      <div
        aria-label={idle ? 'Session setup' : 'Session summary'}
        className={`grid min-h-16 min-w-0 items-center gap-2 border-t border-line py-3 mobile-down:min-h-[66px] ${idle ? 'grid-cols-1' : 'grid-cols-3'}`}
        role="group"
      >
        {idle ? (
          <div className="flex min-w-0 items-center justify-center gap-3 text-center">
            <span className="text-overline uppercase text-muted">
              Rest target
            </span>
            <strong className="font-mono text-[17px] font-semibold leading-[1.2] tabular-nums">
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

      {/* Always reserved: rest adds the ±10 sec controls, and without a fixed
          slot the clock would move up every time rest begins. */}
      <div className="mb-3 flex min-h-11 min-w-0 flex-wrap items-center justify-center gap-2 compact-down:gap-1">
        {adjustments}
      </div>

      <div className="flex min-w-0 flex-col gap-2">
        <div
          className="min-w-0 [&>[data-ui=button]]:w-full mobile-down:[&>[data-ui=button]]:h-[52px]"
          data-stage-primary
        >
          {primaryAction}
        </div>

        <div className="grid min-w-0 grid-cols-2 items-center gap-2 [&>[data-ui=button]]:min-w-0 [&>[data-ui=button]]:px-2 [&>[data-ui=button]:only-child]:col-span-2">
          {footerActions}
        </div>
      </div>
    </section>
  )
}

function Metric({ label, value }: Readonly<{ label: string; value: string }>) {
  return (
    <div className="flex min-w-0 flex-col items-center gap-1 text-center">
      <span className="text-overline leading-[1.4] uppercase tracking-[0.12em] text-muted mobile-down:text-[10px] mobile-down:tracking-[0.08em]">
        {label}
      </span>
      <strong className="font-mono text-[16px] font-semibold leading-[1.2] tabular-nums mobile-down:text-[15px]">
        {value}
      </strong>
    </div>
  )
}
