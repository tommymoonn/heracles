import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type HTMLAttributes,
  type ReactNode,
} from 'react'

import { cn } from '../lib/cn'
import { Tip, type TooltipAlign, type TooltipSide } from './Tooltip'

export type TruncatedTextProps = Readonly<
  Omit<HTMLAttributes<HTMLSpanElement>, 'children'> & {
    children: ReactNode
    /** What the tooltip shows; defaults to the text itself. */
    label?: ReactNode
    side?: TooltipSide
    align?: TooltipAlign
  }
>

/**
 * One line of text that ends in an ellipsis when it runs out of room, and
 * shows the whole text in a tooltip only while it is actually cut off.
 */
export function TruncatedText({
  children,
  label,
  side,
  align = 'start',
  className,
  ...props
}: TruncatedTextProps) {
  const ref = useRef<HTMLSpanElement>(null)
  const [truncated, setTruncated] = useState(false)

  const measure = useCallback(() => {
    const element = ref.current
    if (!element) return
    setTruncated(element.scrollWidth > element.clientWidth + 1)
  }, [])

  useLayoutEffect(() => {
    measure()
    const element = ref.current
    if (!element || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [measure, children])

  return (
    <Tip
      align={align}
      disabled={!truncated}
      label={label ?? children}
      {...(side ? { side } : {})}
    >
      <span
        {...props}
        className={cn('block min-w-0 truncate', className)}
        // Re-check on hover too: a web font or a parent resize can change
        // the fit without resizing this element.
        onPointerEnter={(event) => {
          props.onPointerEnter?.(event)
          measure()
        }}
        ref={ref}
      >
        {children}
      </span>
    </Tip>
  )
}
