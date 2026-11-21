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
    const classes = [
      'inline-flex size-10 min-w-10 items-center justify-center rounded-control border border-transparent bg-transparent text-muted transition-[background-color,border-color,color] duration-[130ms] ease-out focus-visible:outline-2 focus-visible:outline-focus focus-visible:outline-offset-[3px] enabled:hover:bg-raised enabled:hover:text-text aria-[current=page]:bg-raised aria-[current=page]:text-text disabled:cursor-not-allowed disabled:opacity-[0.48] motion-reduce:transition-none pointer-coarse:size-11',
      className ?? '',
    ]
      .filter(Boolean)
      .join(' ')

    return (
      <button
        {...props}
        aria-label={label}
        className={classes}
        data-ui="icon-button"
        ref={ref}
        type={type}
      >
        <span
          aria-hidden="true"
          className="grid size-5 place-items-center text-[20px] leading-none"
        >
          {children}
        </span>
      </button>
    )
  },
)
