import type { SVGProps } from 'react'

// Paths from Lucide Icons. See LUCIDE-LICENSE.txt in this directory.
export type LucideIconName =
  | 'timer'
  | 'list'
  | 'settings'
  | 'sun'
  | 'moon'
  | 'ellipsis'
  | 'arrow-left'
  | 'arrow-right'
  | 'chevron-left'
  | 'chevron-right'
  | 'x'
  | 'undo-2'
  | 'check'
  | 'play'
  | 'pause'
  | 'plus'
  | 'minus'
  | 'download'
  | 'upload'

export interface LucideIconProps extends Omit<
  SVGProps<SVGSVGElement>,
  'children'
> {
  name: LucideIconName
  size?: number
}

export function LucideIcon({ name, size = 20, ...props }: LucideIconProps) {
  return (
    <svg
      {...props}
      aria-hidden="true"
      data-lucide={name}
      fill="none"
      focusable="false"
      height={size}
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={2}
      viewBox="0 0 24 24"
      width={size}
    >
      {name === 'arrow-right' ? (
        <>
          <path d="M5 12h14" />
          <path d="m12 5 7 7-7 7" />
        </>
      ) : null}
      {name === 'chevron-left' ? <path d="m15 18-6-6 6-6" /> : null}
      {name === 'chevron-right' ? <path d="m9 18 6-6-6-6" /> : null}
      {name === 'check' ? <path d="m4 12 5 5L20 6" /> : null}
      {name === 'minus' ? <path d="M5 12h14" /> : null}
      {name === 'download' ? (
        <>
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
          <path d="m7 10 5 5 5-5" />
          <path d="M12 15V3" />
        </>
      ) : null}
      {name === 'upload' ? (
        <>
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
          <path d="M12 3v12" />
          <path d="m17 8-5-5-5 5" />
        </>
      ) : null}
      {name === 'plus' ? (
        <>
          <path d="M5 12h14" />
          <path d="M12 5v14" />
        </>
      ) : null}
      {name === 'pause' ? (
        <>
          <path d="M8 5v14" />
          <path d="M16 5v14" />
        </>
      ) : null}
      {name === 'play' ? <path d="m8 5 11 7-11 7V5Z" /> : null}
      {name === 'sun' ? (
        <>
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" />
        </>
      ) : null}
      {name === 'moon' ? (
        <path d="M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6.5 6.5 0 0 0 8.268 8.268c.344-.215.825-.004.803.401" />
      ) : null}
      {name === 'settings' ? (
        <>
          <path d="M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915" />
          <circle cx="12" cy="12" r="3" />
        </>
      ) : null}
      {name === 'timer' ? (
        <>
          <line x1="10" x2="14" y1="2" y2="2" />
          <line x1="12" x2="15" y1="14" y2="11" />
          <circle cx="12" cy="14" r="8" />
        </>
      ) : null}
      {name === 'list' ? (
        <>
          <path d="M3 5h.01" />
          <path d="M3 12h.01" />
          <path d="M3 19h.01" />
          <path d="M8 5h13" />
          <path d="M8 12h13" />
          <path d="M8 19h13" />
        </>
      ) : null}
      {name === 'ellipsis' ? (
        <>
          <circle cx="12" cy="12" r="1" />
          <circle cx="19" cy="12" r="1" />
          <circle cx="5" cy="12" r="1" />
        </>
      ) : null}
      {name === 'arrow-left' ? (
        <>
          <path d="m12 19-7-7 7-7" />
          <path d="M19 12H5" />
        </>
      ) : null}
      {name === 'x' ? (
        <>
          <path d="M18 6 6 18" />
          <path d="m6 6 12 12" />
        </>
      ) : null}
      {name === 'undo-2' ? (
        <>
          <path d="M9 14 4 9l5-5" />
          <path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5a5.5 5.5 0 0 1-5.5 5.5H11" />
        </>
      ) : null}
    </svg>
  )
}
