import { forwardRef, type ButtonHTMLAttributes } from 'react'

export interface SwitchProps extends Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'aria-label' | 'aria-checked' | 'children' | 'onChange' | 'onClick' | 'type'
> {
  label: string
  checked: boolean
  onCheckedChange: (checked: boolean) => void
}

/** One of the workout's marks, slid across to fill the slot with clay. */
export const Switch = forwardRef<HTMLButtonElement, SwitchProps>(
  function Switch(
    { label, checked, onCheckedChange, className, ...props },
    ref,
  ) {
    const classes = [
      'group inline-flex h-[30px] w-[52px] flex-none items-center justify-start rounded-control border border-transparent px-[8px] transition-[background-color] duration-(--duration-switch) ease focus-visible:outline-2 focus-visible:outline-focus focus-visible:outline-offset-[3px] disabled:cursor-not-allowed disabled:opacity-[0.48] forced-colors:border-[CanvasText] forced-colors:bg-[Canvas]',
      checked ? 'bg-clay' : 'bg-raised enabled:hover:bg-raised-hover',
      className ?? '',
    ]
      .filter(Boolean)
      .join(' ')

    return (
      <button
        {...props}
        aria-checked={checked}
        aria-label={label}
        className={classes}
        data-ui="switch"
        onClick={() => onCheckedChange(!checked)}
        ref={ref}
        role="switch"
        type="button"
      >
        <span
          aria-hidden="true"
          className={[
            // Pressed, the mark gives a little toward where it will go.
            'mark h-[20px] w-[10px] shrink-0 transition-[background-color,translate] duration-(--duration-switch) ease-out motion-reduce:transition-colors forced-colors:[forced-color-adjust:none] forced-colors:bg-[CanvasText]',
            checked
              ? 'translate-x-[24px] bg-canvas group-enabled:group-active:translate-x-[21px] motion-reduce:group-enabled:group-active:translate-x-[24px]'
              : 'bg-subtle group-enabled:group-active:translate-x-[3px] motion-reduce:group-enabled:group-active:translate-x-0',
          ].join(' ')}
        />
      </button>
    )
  },
)
