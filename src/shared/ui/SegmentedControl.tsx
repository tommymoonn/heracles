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
  return (
    <fieldset
      className="ui-segmented-control isolate m-0 inline-flex min-w-0 items-center gap-0.5 rounded-control border border-line bg-raised p-[3px] forced-colors:border-[CanvasText]"
      data-ui="segmented-control"
    >
      <legend className="sr-only">{label}</legend>
      {options.map((option) => (
        <label
          className="relative inline-grid min-w-0 cursor-pointer"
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
          <span className="pointer-events-none grid min-h-[35px] place-items-center rounded-segment px-4 text-[13px] font-button text-muted transition-[background-color,color,box-shadow] duration-[130ms] ease-out peer-checked:bg-surface peer-checked:text-text peer-checked:shadow-segment-selected peer-focus-visible:outline-2 peer-focus-visible:outline-focus peer-focus-visible:outline-offset-[3px] peer-disabled:cursor-not-allowed peer-disabled:opacity-[0.48] motion-reduce:transition-none">
            {option.label}
          </span>
        </label>
      ))}
    </fieldset>
  )
}
