import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react'

export type ButtonVariant = 'primary' | 'secondary' | 'destructive'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  children: ReactNode
  variant?: ButtonVariant
  fullWidth?: boolean
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  function Button(
    {
      children,
      className,
      type = 'button',
      variant = 'secondary',
      fullWidth = false,
      ...props
    },
    ref,
  ) {
    const classes = [
      'ui-button',
      `ui-button--${variant}`,
      fullWidth ? 'ui-button--full' : '',
      className ?? '',
    ]
      .filter(Boolean)
      .join(' ')

    return (
      <button className={classes} ref={ref} type={type} {...props}>
        {children}
      </button>
    )
  },
)
