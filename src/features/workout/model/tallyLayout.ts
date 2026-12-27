/** Twelve labours: a full row is twelve sets. */
export const SETS_PER_ROW = 12
/** Stroke spacing follows the real time between sets, within legible limits. */
const UNITS_PER_SECOND = 0.17
const MIN_STEP = 12
const MAX_STEP = 29
const NEXT_STEP = 22
export const STROKE_WIDTH = 9
/** As the `mark` utility in app.css. */
export const STROKE_SHAPE = 'polygon(0 0, 100% 4%, 68% 100%, 34% 97%)'
/** As drawn by setTally.css. */
const STROKE_HEIGHT = 46
const ROW_GAP = 12

export function strokeStep(completedAtMs: readonly number[], index: number) {
  const current = completedAtMs[index]
  const previous = completedAtMs[index - 1]
  if (current === undefined || previous === undefined) return NEXT_STEP
  const seconds = (current - previous) / 1_000
  return Math.min(MAX_STEP, Math.max(MIN_STEP, seconds * UNITS_PER_SECOND))
}

/** The room a stacked tally takes, in units of `--tally-unit`. */
export function tallySize(completedAtMs: readonly number[]) {
  const rows = Math.ceil(completedAtMs.length / SETS_PER_ROW)
  let width = 0
  for (let row = 0; row < rows; row++) {
    let rowWidth = STROKE_WIDTH
    const end = Math.min(completedAtMs.length, (row + 1) * SETS_PER_ROW)
    for (let index = row * SETS_PER_ROW + 1; index < end; index++) {
      rowWidth += strokeStep(completedAtMs, index)
    }
    width = Math.max(width, rowWidth)
  }
  return {
    width: Math.ceil(width),
    height: rows * STROKE_HEIGHT + Math.max(0, rows - 1) * ROW_GAP,
  }
}
