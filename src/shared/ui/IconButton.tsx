import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react'

export interface IconButtonProps extends Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'aria-label' | 'children'
> {
  label: string
  children: ReactNode
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(
  function IconButton(
    { label, children, className, type = 'button', ...props },
    ref,
  ) {
    const classes = ['ui-icon-button', className ?? '']
      .filter(Boolean)
      .join(' ')

    return (
      <button
        aria-label={label}
        className={classes}
        ref={ref}
        type={type}
        {...props}
      >
        <span aria-hidden="true" className="ui-icon-button__glyph">
          {children}
        </span>
      </button>
    )
  },
)
