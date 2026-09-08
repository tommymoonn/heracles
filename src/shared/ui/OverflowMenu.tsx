import {
  forwardRef,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react'

import { IconButton } from './IconButton'

import './OverflowMenu.css'

export type OverflowMenuItem = Readonly<{
  label: ReactNode
  onSelect: () => void
  disabled?: boolean
  variant?: 'default' | 'destructive'
}>

export type OverflowMenuProps = Readonly<{
  triggerLabel: string
  menuLabel: string
  items: readonly OverflowMenuItem[]
  disabled?: boolean
  className?: string
}>

type InitialFocus = 'first' | 'last'

export const OverflowMenu = forwardRef<HTMLButtonElement, OverflowMenuProps>(
  function OverflowMenu(
    { triggerLabel, menuLabel, items, disabled = false, className },
    forwardedRef,
  ) {
    const [open, setOpen] = useState(false)
    const rootRef = useRef<HTMLDivElement>(null)
    const triggerRef = useRef<HTMLButtonElement | null>(null)
    const menuRef = useRef<HTMLDivElement>(null)
    const initialFocusRef = useRef<InitialFocus>('first')
    const menuId = useId()

    const setTriggerRef = useCallback(
      (node: HTMLButtonElement | null) => {
        triggerRef.current = node
        if (typeof forwardedRef === 'function') {
          forwardedRef(node)
        } else if (forwardedRef) {
          forwardedRef.current = node
        }
      },
      [forwardedRef],
    )

    const enabledItems = useCallback(() => {
      return Array.from(
        menuRef.current?.querySelectorAll<HTMLButtonElement>(
          '[role="menuitem"]:not(:disabled)',
        ) ?? [],
      )
    }, [])

    const focusBoundaryItem = useCallback(
      (boundary: InitialFocus) => {
        const menuItems = enabledItems()
        const target = boundary === 'last' ? menuItems.at(-1) : menuItems[0]
        target?.focus()
      },
      [enabledItems],
    )

    useEffect(() => {
      if (!open) return
      focusBoundaryItem(initialFocusRef.current)
    }, [focusBoundaryItem, open])

    useEffect(() => {
      if (!open) return

      const handlePointerDown = (event: PointerEvent) => {
        const target = event.target
        if (target instanceof Node && !rootRef.current?.contains(target)) {
          setOpen(false)
        }
      }

      document.addEventListener('pointerdown', handlePointerDown)
      return () =>
        document.removeEventListener('pointerdown', handlePointerDown)
    }, [open])

    const openMenu = (initialFocus: InitialFocus = 'first') => {
      if (disabled) return
      initialFocusRef.current = initialFocus
      setOpen(true)
    }

    const closeMenu = (restoreTriggerFocus: boolean) => {
      setOpen(false)
      if (restoreTriggerFocus) triggerRef.current?.focus()
    }

    const moveFocus = (
      event: KeyboardEvent<HTMLDivElement>,
      direction: 1 | -1,
    ) => {
      const menuItems = enabledItems()
      if (menuItems.length === 0) return

      event.preventDefault()
      const currentIndex = menuItems.indexOf(
        document.activeElement as HTMLButtonElement,
      )
      const nextIndex =
        currentIndex < 0
          ? direction > 0
            ? 0
            : menuItems.length - 1
          : (currentIndex + direction + menuItems.length) % menuItems.length
      menuItems[nextIndex]?.focus()
    }

    const classes = ['ui-overflow-menu', className ?? '']
      .filter(Boolean)
      .join(' ')

    return (
      <div
        className={classes}
        onBlur={(event) => {
          if (!open) return

          const nextTarget = event.relatedTarget
          const focusRemainsInMenu =
            nextTarget instanceof Node && menuRef.current?.contains(nextTarget)

          if (!focusRemainsInMenu) {
            setOpen(false)
          }
        }}
        ref={rootRef}
      >
        <IconButton
          aria-controls={open ? menuId : undefined}
          aria-expanded={open}
          aria-haspopup="menu"
          disabled={disabled}
          label={triggerLabel}
          onClick={() => {
            if (open) {
              setOpen(false)
            } else {
              openMenu('first')
            }
          }}
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault()
              if (open) {
                focusBoundaryItem(event.key === 'ArrowUp' ? 'last' : 'first')
              } else {
                openMenu(event.key === 'ArrowUp' ? 'last' : 'first')
              }
            } else if (event.key === 'Escape' && open) {
              event.preventDefault()
              closeMenu(true)
            }
          }}
          ref={setTriggerRef}
        >
          ⋯
        </IconButton>
        {open ? (
          <div
            aria-label={menuLabel}
            className="ui-overflow-menu__surface"
            id={menuId}
            onKeyDown={(event) => {
              switch (event.key) {
                case 'Escape':
                  event.preventDefault()
                  closeMenu(true)
                  break
                case 'ArrowDown':
                  moveFocus(event, 1)
                  break
                case 'ArrowUp':
                  moveFocus(event, -1)
                  break
                case 'Home':
                  event.preventDefault()
                  focusBoundaryItem('first')
                  break
                case 'End':
                  event.preventDefault()
                  focusBoundaryItem('last')
                  break
              }
            }}
            ref={menuRef}
            role="menu"
          >
            {items.map((item, index) => (
              <button
                className={[
                  'ui-overflow-menu__item',
                  item.variant === 'destructive'
                    ? 'ui-overflow-menu__item--destructive'
                    : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                disabled={item.disabled}
                key={index}
                onClick={() => {
                  setOpen(false)
                  item.onSelect()
                }}
                role="menuitem"
                tabIndex={-1}
                type="button"
              >
                {item.label}
              </button>
            ))}
          </div>
        ) : null}
      </div>
    )
  },
)
