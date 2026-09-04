import { useEffect, useRef } from 'react'

import { Button } from '../../../shared/ui'

import './SavedSessionSurface.css'

export type SavedSessionSurfaceProps = Readonly<{
  sessionId: string
  onBack: () => void
}>

export function SavedSessionSurface({
  sessionId,
  onBack,
}: SavedSessionSurfaceProps) {
  const titleRef = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    titleRef.current?.focus()
  }, [])

  return (
    <section
      aria-labelledby="saved-session-title"
      className="saved-session-surface"
      data-session-id={sessionId}
    >
      <div>
        <p className="saved-session-surface__eyebrow">Records</p>
        <h1 id="saved-session-title" ref={titleRef} tabIndex={-1}>
          Saved session
        </h1>
        <p className="saved-session-surface__description">
          Session detail is not available yet.
        </p>
      </div>
      <Button onClick={onBack}>Back to Records</Button>
    </section>
  )
}
