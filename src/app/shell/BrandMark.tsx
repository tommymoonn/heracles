import type { ResolvedAppTheme } from '../../features/settings/themePreference'

/**
 * XII, for the twelve labours. Drawn with the palette rather than loaded as
 * the favicon, so the rest clay can recolor it with the rest of the header.
 */
export function BrandMark({ theme }: Readonly<{ theme: ResolvedAppTheme }>) {
  const light = theme === 'light'
  return (
    <svg
      aria-hidden="true"
      // The odd pixel puts the mark on whole pixels in the header's odd height.
      className="mb-px size-7 flex-none"
      data-brand-mark
      viewBox="0 0 64 64"
    >
      <rect
        className={light ? 'fill-action' : 'fill-canvas'}
        height="64"
        rx="12"
        width="64"
      />
      <g className={light ? 'fill-on-action' : 'fill-text'}>
        <path d="M12.25 20.5h6.9l5.92 7.68 5.93-7.68h6.9l-8.47 11 8.59 12h-7.05l-5.9-8.23-5.91 8.23h-7.03l8.6-12z" />
        <path d="M39.25 20.5h5.05v23h-5.05zM47.6 20.5h5.05v23H47.6z" />
      </g>
    </svg>
  )
}
