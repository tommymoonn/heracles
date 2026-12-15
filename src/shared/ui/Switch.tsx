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
      'group inline-flex h-[26px] w-[46px] flex-none items-center justify-start rounded-switch border p-[3px] transition-[background-color,border-color] duration-(--duration-switch) ease focus-visible:outline-2 focus-visible:outline-focus focus-visible:outline-offset-[3px] disabled:cursor-not-allowed disabled:opacity-[0.48] forced-colors:border-[CanvasText] forced-colors:bg-[Canvas]',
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
            // The thumb widens while pressed (anchored to its resting side) so
            // the switch feels physical before it flips.
            'h-[18px] w-[18px] shrink-0 rounded-full transition-[background-color,translate,width] duration-(--duration-switch) ease-out group-enabled:group-active:w-[22px] motion-reduce:transition-colors motion-reduce:group-enabled:group-active:w-[18px] forced-colors:[forced-color-adjust:none] forced-colors:bg-[CanvasText]',
            checked
              ? 'translate-x-[20px] bg-on-action group-enabled:group-active:translate-x-[16px] motion-reduce:group-enabled:group-active:translate-x-[20px]'
              : 'bg-subtle',
          ].join(' ')}
        />
      </button>
    )
  },
)
