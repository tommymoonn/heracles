import { forwardRef, type ButtonHTMLAttributes } from 'react'

export interface SwitchProps extends Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'aria-label' | 'aria-checked' | 'children' | 'onChange' | 'onClick' | 'type'
> {
  label: string
  checked: boolean
  onCheckedChange: (checked: boolean) => void
}

export const Switch = forwardRef<HTMLButtonElement, SwitchProps>(
  function Switch(
    { label, checked, onCheckedChange, className, ...props },
    ref,
  ) {
    const classes = [
      'inline-flex h-[26px] w-[46px] flex-none items-center justify-start rounded-switch border p-[3px] transition-[background-color,border-color] duration-[130ms] ease-out focus-visible:outline-2 focus-visible:outline-focus focus-visible:outline-offset-[3px] disabled:cursor-not-allowed disabled:opacity-[0.48] motion-reduce:transition-none forced-colors:border-[CanvasText] forced-colors:bg-[Canvas]',
      checked ? 'border-action bg-action' : 'border-subtle bg-raised',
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
            'size-[18px] shrink-0 rounded-full transition-[background-color,transform] duration-[130ms] ease-out motion-reduce:transition-none forced-colors:[forced-color-adjust:none] forced-colors:bg-[CanvasText]',
            checked ? 'translate-x-[20px] bg-on-action' : 'bg-subtle',
          ].join(' ')}
        />
      </button>
    )
  },
)
