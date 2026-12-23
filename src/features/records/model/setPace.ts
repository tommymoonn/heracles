import { formatClock } from '../../../shared/lib/duration'

/** Closer than this to the usual gap, the longest one says nothing new. */
const NOTABLE_DIFFERENCE_MS = 10_000

/**
 * What the tally's spacing shows, in words. Gaps run from one set's
 * completion to the next, so they include the set itself, not only the rest.
 */
export function describeSetPace(completedAtMs: readonly number[]) {
  const gaps = completedAtMs
    .slice(1)
    .map((completedAt, index) => completedAt - (completedAtMs[index] ?? 0))
  const longest = Math.max(...gaps)
  const usual = [...gaps].sort((left, right) => left - right)[gaps.length >> 1]
  if (usual === undefined) return null
  // Sets tapped seconds apart have no pace worth describing.
  if (longest < NOTABLE_DIFFERENCE_MS) return null
  if (gaps.length === 1) return `${formatClock(usual)} between the two sets.`

  const pace = `Usually ${formatClock(usual)} from one set to the next.`
  return longest - usual < NOTABLE_DIFFERENCE_MS
    ? pace
    : `${pace} Longest gap ${formatClock(longest)}, before set ${gaps.indexOf(longest) + 2}.`
}
