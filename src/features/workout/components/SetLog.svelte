<script lang="ts">
  import { formatClock } from '../../../shared/lib/duration'
  import { plural } from '../../../shared/lib/plural'
  import Button from '../../../shared/ui/Button.svelte'
  import Dialog from '../../../shared/ui/Dialog.svelte'
  import Icon from '../../../shared/ui/Icon.svelte'
  import type { SessionLogRow } from '../model/currentSessionLog'

  interface Props {
    /** Latest first. */
    rows: readonly SessionLogRow[]
    canUndo: boolean
    pending: boolean
    error: string | null
    onundo: (row: SessionLogRow) => void
    onclose: () => void
  }

  let { rows, canUndo, pending, error, onundo, onclose }: Props = $props()

  let undoButton = $state<HTMLButtonElement>()

  const undoable = $derived(canUndo ? rows[0] : undefined)
  const undoLabel = $derived(
    undoable && `Undo Set ${undoable.setNumber} completion`,
  )

  export function focusUndo() {
    undoButton?.focus()
  }
</script>

<Dialog {onclose} sheet subtitle={plural(rows.length, 'set')} title="Set log">
  <section aria-label="Set log" class="flex min-h-0 flex-col">
    {#if error}
      <p class="mb-3 text-sm text-danger" role="alert">{error}</p>
    {/if}
    <div class="mb-1 flex justify-end">
      <Button
        bind:element={undoButton}
        aria-label={undoLabel}
        disabled={pending || !undoable}
        onclick={() => {
          if (undoable) onundo(undoable)
        }}
        size="small"
        title={undoLabel}
      >
        <Icon name="undo-2" size={15} />
        Undo last set
      </Button>
    </div>
    {#if rows.length === 0}
      <p class="min-h-24 pt-2 text-sm text-muted">No sets yet.</p>
    {:else}
      <div
        class="-mx-5 flex max-h-[min(55svh,430px)] min-h-0 flex-col border-t border-line px-5"
      >
        <!-- Focusable, so the keyboard can scroll it. -->
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <ol
          aria-label="Completed sets, scrollable"
          class="relative mt-2 min-h-0 flex-1 list-none overflow-x-hidden overflow-y-auto overscroll-contain p-0 [scrollbar-color:var(--line)_transparent] [scrollbar-gutter:stable] [scrollbar-width:thin] focus-visible:outline-2 focus-visible:outline-focus focus-visible:outline-offset-[-2px]"
          tabindex="0"
        >
          {#each rows as row (row.setId)}
            <li
              aria-label="Set {row.setNumber}"
              class="grid grid-cols-[28px_minmax(0,1fr)_auto] items-center gap-3 border-b border-line py-3 last:border-b-0"
            >
              <span
                class="font-mono text-xs font-semibold text-subtle tabular-nums"
              >
                {String(row.setNumber).padStart(2, '0')}
              </span>
              <span class="min-w-0">
                <strong
                  class="block font-mono text-[15px] leading-[1.3] font-semibold tabular-nums"
                >
                  {formatClock(row.completionElapsedMs)}
                </strong>
                <span
                  class="mt-[3px] block text-compact leading-[1.4] text-muted"
                >
                  Completed at
                </span>
              </span>
              <span
                class="font-mono text-xs whitespace-nowrap text-muted tabular-nums"
              >
                <span class="sr-only">Rest target</span>
                <strong class="font-normal">
                  {formatClock(row.restTargetMs)}
                </strong>
                target
              </span>
            </li>
          {/each}
        </ol>
      </div>
    {/if}
    <div class="mt-4 flex justify-end">
      <!-- Closes through the sheet so it slides away instead of vanishing. -->
      <Button data-dialog-close fullWidth>Close</Button>
    </div>
  </section>
</Dialog>
