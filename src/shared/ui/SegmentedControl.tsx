import { useState } from 'react'

export interface SegmentedControlOption<T extends string> {
  value: T
  label: string
  disabled?: boolean
}

export interface SegmentedControlProps<T extends string> {
  label: string
  name: string
  value: T
  options: readonly SegmentedControlOption<T>[]
  onChange: (value: T) => void
}

/** `gap-5`, for the mark's own arithmetic. */
const GAP_PX = 20

/** A choice of views: names, with a chiselled line under the current one. */
export function SegmentedControl<T extends string>({
  label,
  name,
  value,
  options,
  onChange,
}: SegmentedControlProps<T>) {
  // Arrow-key changes are keyboard actions: the mark jumps instead of sliding.
  const [instant, setInstant] = useState(false)
  const selectedIndex = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  )

  return (
    <fieldset
      className="relative m-0 grid min-w-0 auto-cols-fr grid-flow-col items-center gap-5 border-0 p-0"
      data-ui="segmented-control"
      onKeyDown={() => setInstant(true)}
      onPointerDown={() => setInstant(false)}
    >
      <legend className="sr-only">{label}</legend>
      <span
        aria-hidden="true"
        className={`absolute bottom-1 left-0 h-[5px] bg-clay [clip-path:polygon(0_0,100%_20%,97%_80%,2%_100%)] forced-colors:[forced-color-adjust:none] forced-colors:bg-[CanvasText] ${
          instant
            ? ''
            : 'transition-transform duration-(--duration-seg) ease-in-out motion-reduce:transition-none'
        }`}
        data-segment-mark
        style={{
          width: `calc((100% - ${(options.length - 1) * GAP_PX}px) / ${options.length})`,
          transform: `translateX(calc(${selectedIndex} * (100% + ${GAP_PX}px)))`,
        }}
      />
      {options.map((option) => (
        <label
          className="group relative inline-grid min-w-0 cursor-pointer"
          key={option.value}
        >
          <input
            checked={value === option.value}
            className="peer absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
            disabled={option.disabled}
            name={name}
            onChange={() => onChange(option.value)}
            type="radio"
            value={option.value}
          />
          <span className="pointer-events-none grid min-h-11 place-items-center rounded-segment text-[15px] font-button whitespace-nowrap text-muted transition-colors duration-(--duration-color) peer-checked:text-text peer-focus-visible:outline-2 peer-focus-visible:outline-focus peer-focus-visible:outline-offset-[2px] peer-disabled:cursor-not-allowed peer-disabled:opacity-[0.48] group-hover:text-text">
            {option.label}
          </span>
        </label>
      ))}
    </fieldset>
  )
}
