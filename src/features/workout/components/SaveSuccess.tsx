import './SaveSuccess.css'

export function SaveSuccess() {
  return (
    <section
      aria-labelledby="save-success-title"
      className="save-success"
      role="status"
    >
      <div className="save-success__content">
        <p className="save-success__eyebrow">Saved</p>
        <h1 id="save-success-title">Session saved</h1>
        <p className="save-success__message">Workout saved locally.</p>
      </div>
    </section>
  )
}
