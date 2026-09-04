import { useEffect, useRef } from 'react'

import './SaveSuccess.css'

export function SaveSuccess() {
  const titleRef = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    titleRef.current?.focus()
  }, [])

  return (
    <section aria-labelledby="save-success-title" className="save-success">
      <p className="save-success__eyebrow">Saved</p>
      <h1 id="save-success-title" ref={titleRef} tabIndex={-1}>
        Session saved
      </h1>
      <p className="save-success__message">Workout saved locally.</p>
    </section>
  )
}
