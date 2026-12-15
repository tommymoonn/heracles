import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react'

import { Tip, type TooltipSide } from './Tooltip'

export interface IconButtonProps extends Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'aria-label' | 'children'
> {
  label: string
  children: ReactNode
  /**
   * An icon alone does not say what it does, so the label also shows as a
   * tooltip. `false` turns it off (e.g. while the button's own menu is open).
   */
  tooltip?: boolean
  tooltipSide?: TooltipSide
  /** Keyboard shortcut shown in the tooltip. */
  shortcut?: string
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(
  function IconButton(
    {
      label,
      children,
      className,
      type = 'button',
      tooltip = true,
      tooltipSide,
      shortcut,
      ...props
    },
    ref,
  ) {
    const classes = [
      'press inline-flex size-10 min-w-10 items-center justify-center rounded-control border border-transparent bg-transparent text-muted focus-visible:outline-2 focus-visible:outline-focus focus-visible:outline-offset-[3px] enabled:hover:bg-raised enabled:hover:text-text aria-[current=page]:bg-raised aria-[current=page]:text-text disabled:cursor-not-allowed disabled:opacity-[0.48] pointer-coarse:size-11',
      className ?? '',
    ]
      .filter(Boolean)
      .join(' ')

    return (
      <Tip
        disabled={!tooltip}
        label={label}
        {...(shortcut ? { shortcut } : {})}
        {...(tooltipSide ? { side: tooltipSide } : {})}
      >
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
      </Tip>
    )
  },
)
