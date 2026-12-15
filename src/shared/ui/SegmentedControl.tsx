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

export function SegmentedControl<T extends string>({
  label,
  name,
  value,
  options,
  onChange,
}: SegmentedControlProps<T>) {
  // Arrow-key changes are keyboard actions: the pill jumps instead of sliding.
  const [instant, setInstant] = useState(false)
  const selectedIndex = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  )

  return (
    <fieldset
      className="relative isolate m-0 grid min-w-0 auto-cols-fr grid-flow-col items-center gap-0 rounded-control border border-line bg-raised p-[3px] forced-colors:border-[CanvasText]"
      data-ui="segmented-control"
      onKeyDown={() => setInstant(true)}
      onPointerDown={() => setInstant(false)}
    >
      <legend className="sr-only">{label}</legend>
      <span
        aria-hidden="true"
        className={`absolute top-[3px] bottom-[3px] left-[3px] -z-10 rounded-segment bg-surface shadow-segment-selected ${
          instant
            ? ''
            : 'transition-transform duration-(--duration-seg) ease-in-out motion-reduce:transition-none'
        }`}
        data-segment-pill
        style={{
          width: `calc((100% - 6px) / ${options.length})`,
          transform: `translateX(${selectedIndex * 100}%)`,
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
          <span className="pointer-events-none grid min-h-9 place-items-center rounded-segment px-4 text-[13px] font-button whitespace-nowrap text-muted transition-colors duration-(--duration-color) peer-checked:text-text peer-focus-visible:outline-2 peer-focus-visible:outline-focus peer-focus-visible:outline-offset-[3px] peer-disabled:cursor-not-allowed peer-disabled:opacity-[0.48] group-hover:text-text forced-colors:peer-checked:outline-1 forced-colors:peer-checked:outline-[CanvasText]">
            {option.label}
          </span>
        </label>
      ))}
    </fieldset>
  )
}
