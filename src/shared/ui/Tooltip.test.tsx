import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { IconButton } from './IconButton'
import {
  Tip,
  TOOLTIP_OPEN_DELAY_MS,
  TooltipGroup,
  TooltipProvider,
} from './Tooltip'
import { TruncatedText } from './TruncatedText'

function openTooltips() {
  return document.querySelectorAll('[data-slot="tooltip-content"][data-open]')
}

function hover(element: Element) {
  fireEvent.pointerEnter(element, { pointerType: 'mouse' })
  fireEvent.mouseEnter(element)
  fireEvent.mouseMove(element)
}

async function advance(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
}

describe('Tooltip', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('waits before the first tooltip opens on hover', async () => {
    render(
      <TooltipProvider>
        <Tip label="Alpha">
          <button type="button">a</button>
        </Tip>
      </TooltipProvider>,
    )

    hover(screen.getByRole('button', { name: 'a' }))
    await advance(TOOLTIP_OPEN_DELAY_MS - 50)
    expect(openTooltips()).toHaveLength(0)
    await advance(50)
    expect(openTooltips()).toHaveLength(1)
    expect(openTooltips()[0]).toHaveTextContent('Alpha')
  })

  it('shares one popup across a group and moves it between triggers', async () => {
    render(
      <TooltipProvider>
        <TooltipGroup>
          <Tip label="First">
            <button type="button">1</button>
          </Tip>
          <Tip label="Second">
            <button type="button">2</button>
          </Tip>
        </TooltipGroup>
      </TooltipProvider>,
    )

    hover(screen.getByRole('button', { name: '1' }))
    await advance(TOOLTIP_OPEN_DELAY_MS)
    const popup = openTooltips()[0]
    expect(popup).toHaveTextContent('First')

    hover(screen.getByRole('button', { name: '2' }))
    await advance(0)
    expect(openTooltips()).toHaveLength(1)
    // The same element, so the positioner can slide instead of remounting.
    expect(openTooltips()[0]).toBe(popup)
    expect(popup).toHaveTextContent('Second')
  })

  it('labels icon buttons and keeps their forwarded ref', async () => {
    const ref = { current: null as HTMLButtonElement | null }
    render(
      <TooltipProvider>
        <IconButton label="Close dialog" ref={ref} shortcut="Esc">
          x
        </IconButton>
      </TooltipProvider>,
    )

    const button = screen.getByRole('button', { name: 'Close dialog' })
    expect(ref.current).toBe(button)
    hover(button)
    await advance(TOOLTIP_OPEN_DELAY_MS)
    expect(openTooltips()[0]).toHaveTextContent('Close dialogEsc')
  })

  it('stays closed when an icon button turns its tooltip off', async () => {
    render(
      <TooltipProvider>
        <IconButton label="More" tooltip={false}>
          …
        </IconButton>
      </TooltipProvider>,
    )

    hover(screen.getByRole('button', { name: 'More' }))
    await advance(TOOLTIP_OPEN_DELAY_MS * 2)
    expect(openTooltips()).toHaveLength(0)
  })
})

describe('TruncatedText', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('shows no tooltip while the text fits', async () => {
    render(
      <TooltipProvider>
        <TruncatedText>Short</TruncatedText>
      </TooltipProvider>,
    )

    hover(screen.getByText('Short'))
    await advance(TOOLTIP_OPEN_DELAY_MS * 2)
    expect(openTooltips()).toHaveLength(0)
  })

  it('shows the whole text once it is cut off', async () => {
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(300)
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(120)
    render(
      <TooltipProvider>
        <TruncatedText>Wednesday, January 14, 2026 at 6:30 PM</TruncatedText>
      </TooltipProvider>,
    )

    hover(screen.getByText('Wednesday, January 14, 2026 at 6:30 PM'))
    await advance(TOOLTIP_OPEN_DELAY_MS)
    expect(openTooltips()[0]).toHaveTextContent(
      'Wednesday, January 14, 2026 at 6:30 PM',
    )
  })
})
