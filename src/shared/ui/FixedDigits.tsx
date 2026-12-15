import { Fragment } from 'react'

export type FixedDigitsProps = Readonly<{
  value: string
  className?: string
  /** Width of each digit cell. The default fits DM Sans' widest digit ink. */
  cellClassName?: string
}>

/**
 * DM Sans ships without tabular figures, so `tabular-nums` has no effect and
 * a "1" is half as wide as a "0". Live numbers that are centred or
 * right-aligned would jiggle every tick. Each digit gets a fixed-width cell
 * instead; an sr-only copy keeps the text intact for assistive technology
 * and text search.
 */
export function FixedDigits({
  value,
  className,
  cellClassName = 'w-[0.64em]',
}: FixedDigitsProps) {
  // Nothing to stabilise: render the text once, as text.
  if (!/\d/.test(value)) return <span className={className}>{value}</span>

  return (
    <>
      <span className="sr-only">{value}</span>
      <span aria-hidden="true" className={className}>
        <DigitCells cellClassName={cellClassName} value={value} />
      </span>
    </>
  )
}

export function DigitCells({
  value,
  cellClassName = 'w-[0.64em]',
}: Readonly<{ value: string; cellClassName?: string }>) {
  return [...value].map((character, index) =>
    /\d/.test(character) ? (
      // The glyph is drawn from the attribute, so the cell holds no text
      // node: the readable value lives once, in the sr-only copy or label.
      <span
        className={`inline-block text-center before:content-[attr(data-digit)] ${cellClassName}`}
        data-digit={character}
        key={index}
      />
    ) : (
      <Fragment key={index}>{character}</Fragment>
    ),
  )
}
