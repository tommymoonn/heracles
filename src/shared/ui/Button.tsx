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
  standard: 'h-[42px] min-h-[42px] px-4 text-button',
  small: 'h-[35px] min-h-[35px] px-[11px] text-xs font-button',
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
      'inline-flex items-center justify-center gap-[9px] rounded-control border font-sans leading-[1.2] whitespace-nowrap no-underline transition-[background-color,border-color,color] duration-[130ms] ease-out focus-visible:outline-2 focus-visible:outline-focus focus-visible:outline-offset-[3px] disabled:cursor-not-allowed disabled:opacity-[0.48] motion-reduce:transition-none',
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
