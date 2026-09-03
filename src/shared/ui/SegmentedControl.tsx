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
    <fieldset className="ui-segmented-control">
      <legend className="ui-visually-hidden">{label}</legend>
      {options.map((option) => (
        <label className="ui-segmented-control__option" key={option.value}>
          <input
            checked={value === option.value}
            disabled={option.disabled}
            name={name}
            onChange={() => onChange(option.value)}
            type="radio"
            value={option.value}
          />
          <span>{option.label}</span>
        </label>
      ))}
    </fieldset>
  )
}
