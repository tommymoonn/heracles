<!-- The default rest: the timer's own figure, typed into directly. -->
<script lang="ts">
  import { formatClock } from '../../../shared/lib/duration'
  import Button from '../../../shared/ui/Button.svelte'
  import { preferences } from '../preferences.svelte'

  /** Resolves to whether it was saved. */
  let { save }: { save: (defaultRestDurationMs: number) => boolean } = $props()

  const PRESETS_S = [60, 90, 120, 180]
  const SAVED_MESSAGE = 'Saved. Applies to new rest periods.'

  const savedMs = $derived(preferences.settings.defaultRestDurationMs)

  let draft = $state(draftFrom(preferences.settings.defaultRestDurationMs))
  let touched = $state(false)
  let invalid = $state({ minutes: false, seconds: false })
  let message = $state('')

  const parts = [
    { name: 'minutes', label: 'Minutes', max: 999 },
    { name: 'seconds', label: 'Seconds', max: 59 },
  ] as const
  const inputs: Record<string, HTMLInputElement> = $state({})

  function draftFrom(milliseconds: number) {
    const total = Math.floor(milliseconds / 1_000)
    return {
      minutes: `${Math.floor(total / 60)}`,
      seconds: `${total % 60}`.padStart(2, '0'),
    }
  }

  function submit() {
    message = ''
    const wrong = parts.filter(
      ({ name, max }) =>
        !/^\d+$/.test(draft[name]) || Number(draft[name]) > max,
    )
    for (const { name } of parts) {
      invalid[name] = wrong.some((part) => part.name === name)
    }
    if (wrong[0]) {
      inputs[wrong[0].name]?.focus()
      return
    }

    const { minutes, seconds } = draft
    if (touched && !save((Number(minutes) * 60 + Number(seconds)) * 1_000)) {
      return
    }
    touched = false
    message = SAVED_MESSAGE
  }

  function applyPreset(milliseconds: number) {
    if (!save(milliseconds)) return
    draft = draftFrom(milliseconds)
    touched = false
    invalid = { minutes: false, seconds: false }
    message = SAVED_MESSAGE
  }
</script>

<form
  novalidate
  onsubmit={(event) => {
    event.preventDefault()
    submit()
  }}
>
  <div data-rest-figure>
    {#each parts as { name, label, max }, index (name)}
      {#if index > 0}<span aria-hidden="true" data-rest-colon>:</span>{/if}
      <div data-rest-part>
        <!-- As wide as the digits it holds. -->
        <input
          bind:this={inputs[name]}
          id="rest-{name}"
          style:--digits={Math.min(
            `${max}`.length,
            Math.max(1, draft[name].length),
          )}
          aria-describedby={invalid[name] ? `rest-${name}-error` : undefined}
          aria-invalid={invalid[name] ? true : undefined}
          inputmode="numeric"
          {max}
          min={0}
          onfocus={(event) => event.currentTarget.select()}
          oninput={(event) => {
            draft[name] = event.currentTarget.value
            touched = true
            invalid[name] = false
            message = ''
          }}
          step={1}
          type="number"
          value={draft[name]}
        />
        <label for="rest-{name}">{label}</label>
      </div>
    {/each}
  </div>

  <h2 id="rest-target-title">Rest between sets</h2>
  <div data-rest-message>
    <p class="text-muted" role="status">{message}</p>
    {#each parts as { name, label, max } (name)}
      {#if invalid[name]}
        <p class="text-danger" id="rest-{name}-error">
          {label} must be a whole number from 0 to {max}.
        </p>
      {/if}
    {/each}
  </div>

  <div aria-label="Rest target presets" data-rest-presets role="group">
    {#each PRESETS_S as seconds (seconds)}
      <Button
        aria-pressed={!touched && savedMs === seconds * 1_000}
        class="px-0 tabular-nums aria-pressed:bg-clay aria-pressed:text-canvas aria-pressed:enabled:hover:bg-clay"
        onclick={() => applyPreset(seconds * 1_000)}
      >
        {formatClock(seconds * 1_000)}
      </Button>
    {/each}
  </div>
  <Button fullWidth type="submit" variant={touched ? 'primary' : 'standard'}>
    Save target
  </Button>
</form>
