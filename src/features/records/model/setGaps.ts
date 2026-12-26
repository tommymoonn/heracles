import type { CompletedWorkoutState } from '../../workout/model/workoutState'

type SavedSet = CompletedWorkoutState['session']['sets'][number]

export type SetGap = Readonly<{
  setNumber: number
  /** From the previous set's completion, or the start, to this one's. */
  gapMs: number
  /** The planned rest within the gap, as a share of the widest bar. */
  restShare: number
  /** What came after it: the set, and any rest beyond the plan. */
  restOfGapShare: number
  /** The bar is longer than drawn. */
  cutShort: boolean
}>

export type SetGaps = Readonly<{
  gaps: readonly SetGap[]
  /** The planned rest, when it was the same before every set. */
  restTargetMs: number | null
}>

/** One very long gap must not shrink every other bar to nothing. */
const LONGEST_BAR_IN_USUAL_GAPS = 3

/**
 * How long each set took to come around. The app knows when a set was
 * completed, not when it began, so a gap divides into the rest that was
 * planned and everything after it.
 */
export function buildSetGaps(sets: readonly SavedSet[]): SetGaps {
  const spans = sets.map((set, index) => {
    const previous = sets[index - 1]
    const gapMs =
      set.activeElapsedAtCompletionMs -
      (previous?.activeElapsedAtCompletionMs ?? 0)
    // A set's rest target is for the rest that follows it.
    return { set, gapMs, plannedMs: previous?.restTargetMs ?? 0 }
  })
  const planned = spans.slice(1).map(({ plannedMs }) => plannedMs)
  const sorted = spans.map(({ gapMs }) => gapMs).sort((a, b) => a - b)
  const longest = sorted[sorted.length - 1] ?? 0
  const usual = sorted[sorted.length >> 1] ?? 0
  // At least the planned rest, so sets seconds apart look as short as they are.
  const widest = Math.max(
    1,
    ...planned,
    Math.min(longest, usual * LONGEST_BAR_IN_USUAL_GAPS),
  )

  return {
    gaps: spans.map(({ set, gapMs, plannedMs }) => {
      const shownMs = Math.min(gapMs, widest)
      const restMs = Math.min(shownMs, plannedMs)
      return {
        setNumber: set.setNumber,
        gapMs,
        restShare: restMs / widest,
        restOfGapShare: (shownMs - restMs) / widest,
        cutShort: gapMs > widest,
      }
    }),
    restTargetMs:
      planned[0] !== undefined && planned.every((ms) => ms === planned[0])
        ? planned[0]
        : null,
  }
}
