import type { InputHTMLAttributes, ReactNode, Ref } from 'react'

export interface FieldProps {
  id: string
  label: ReactNode
  description?: ReactNode
  error?: ReactNode
  inputRef?: Ref<HTMLInputElement>
  inputProps?: Omit<
    InputHTMLAttributes<HTMLInputElement>,
    'id' | 'aria-describedby' | 'aria-invalid'
  >
}

export function Field({
  id,
  label,
  description,
  error,
  inputRef,
  inputProps,
}: FieldProps) {
  const descriptionId = description ? `${id}-description` : undefined
  const errorId = error ? `${id}-error` : undefined
  const describedBy =
    [descriptionId, errorId].filter(Boolean).join(' ') || undefined
  const { className: inputClassName, ...nativeInputProps } = inputProps ?? {}
  const numericInput = nativeInputProps.type === 'number'

  return (
    <div className="ui-field grid min-w-0 gap-[7px]" data-ui="field">
      <label
        className="block text-compact font-semibold leading-[1.4] text-muted"
        htmlFor={id}
      >
        {label}
      </label>
      {description ? (
        <div
          className="text-support leading-[1.45] text-muted"
          id={descriptionId}
        >
          {description}
        </div>
      ) : null}
      <input
        {...nativeInputProps}
        ref={inputRef}
        aria-describedby={describedBy}
        aria-invalid={error ? true : undefined}
        className={[
          'min-h-[42px] rounded-control border border-line bg-surface px-3 font-sans text-body text-text transition-colors duration-[130ms] ease-out placeholder:text-subtle focus-visible:border-subtle focus-visible:outline-2 focus-visible:outline-focus focus-visible:outline-offset-[3px] aria-[invalid=true]:border-danger disabled:cursor-not-allowed disabled:opacity-[0.48] motion-reduce:transition-none',
          numericInput
            ? 'w-[88px] text-center tabular-nums lining-nums'
            : 'w-full',
          inputClassName ?? '',
        ]
          .filter(Boolean)
          .join(' ')}
        id={id}
      />
      {error ? (
        <div
          className="mt-[7px] max-w-[130px] text-xs leading-[1.35] text-danger"
          id={errorId}
        >
          {error}
        </div>
      ) : null}
    </div>
  )
}
