import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react'

export type ButtonVariant = 'standard' | 'primary' | 'quiet' | 'danger'
export type ButtonSize = 'standard' | 'small' | 'large'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  children: ReactNode
  variant?: ButtonVariant
  size?: ButtonSize
  fullWidth?: boolean
}

const variantClasses: Record<ButtonVariant, string> = {
  standard: 'border-line bg-transparent text-text enabled:hover:bg-raised',
  primary:
    'border-action bg-action text-on-action enabled:hover:border-action-hover enabled:hover:bg-action-hover',
  quiet:
    'border-transparent bg-transparent text-muted enabled:hover:bg-raised enabled:hover:text-text',
  danger:
    'border-line bg-transparent text-danger enabled:hover:border-danger enabled:hover:bg-raised',
}

const sizeClasses: Record<ButtonSize, string> = {
  // Three heights only: 36 (small), 44 (standard), 56 (large).
  standard: 'h-11 min-h-11 px-4 text-button',
  small: 'h-9 min-h-9 px-3 text-[13px] font-button',
  large: 'h-14 min-h-14 px-4 text-button-large tracking-[-0.01em]',
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  function Button(
    {
      children,
      className,
      type = 'button',
      variant = 'standard',
      size = 'standard',
      fullWidth = false,
      ...props
    },
    ref,
  ) {
    const classes = [
      'press inline-flex items-center justify-center gap-2 rounded-control border font-sans leading-[1.2] whitespace-nowrap no-underline focus-visible:outline-2 focus-visible:outline-focus focus-visible:outline-offset-[3px] disabled:cursor-not-allowed disabled:opacity-[0.48]',
      variantClasses[variant],
      sizeClasses[size],
      fullWidth ? 'w-full' : '',
      className ?? '',
    ]
      .filter(Boolean)
      .join(' ')

    return (
      <button
        {...props}
        className={classes}
        data-size={size}
        data-ui="button"
        data-variant={variant}
        ref={ref}
        type={type}
      >
        {children}
      </button>
    )
  },
)
