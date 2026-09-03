import type { InputHTMLAttributes, ReactNode } from 'react'

export interface FieldProps {
  id: string
  label: ReactNode
  description?: ReactNode
  error?: ReactNode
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
  inputProps,
}: FieldProps) {
  const descriptionId = description ? `${id}-description` : undefined
  const errorId = error ? `${id}-error` : undefined
  const describedBy =
    [descriptionId, errorId].filter(Boolean).join(' ') || undefined

  return (
    <div className="ui-field">
      <label className="ui-field__label" htmlFor={id}>
        {label}
      </label>
      {description ? (
        <div className="ui-field__description" id={descriptionId}>
          {description}
        </div>
      ) : null}
      <input
        {...inputProps}
        aria-describedby={describedBy}
        aria-invalid={error ? true : undefined}
        className={['ui-field__input', inputProps?.className ?? '']
          .filter(Boolean)
          .join(' ')}
        id={id}
      />
      {error ? (
        <div className="ui-field__error" id={errorId}>
          {error}
        </div>
      ) : null}
    </div>
  )
}
