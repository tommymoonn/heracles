import type { ButtonHTMLAttributes, ReactNode } from 'react'

export interface IconButtonProps extends Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'aria-label' | 'children'
> {
  label: string
  children: ReactNode
}

export function IconButton({
  label,
  children,
  className,
  type = 'button',
  ...props
}: IconButtonProps) {
  const classes = ['ui-icon-button', className ?? ''].filter(Boolean).join(' ')

  return (
    <button aria-label={label} className={classes} type={type} {...props}>
      <span aria-hidden="true" className="ui-icon-button__glyph">
        {children}
      </span>
    </button>
  )
}
