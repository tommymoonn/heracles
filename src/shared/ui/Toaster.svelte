<!--
  Notices, from anywhere, with `toast` from svelte-sonner. The stacking, the
  swipe and the timing are Sonner's; the look is the app's. Unstyled, or which
  stylesheet loads last would decide between the two.
-->
<script lang="ts">
  import { Toaster } from 'svelte-sonner'
</script>

<!-- On phones, clear of the navigation at the foot of the page. -->
<Toaster
  mobileOffset={{ bottom: 'calc(74px + env(safe-area-inset-bottom))' }}
  pauseWhenPageIsHidden
  position="bottom-center"
  toastOptions={{ unstyled: true, class: 'notice' }}
/>

<style>
  :global(.notice) {
    display: flex;
    /* All alike, or a stack of them would look ragged. */
    width: 100%;
    min-height: 52px;
    align-items: center;
    gap: 8px;
    padding: 8px 8px 8px 16px;
    border: 1px solid var(--line);
    border-radius: var(--radius-control);
    background: var(--surface);
    box-shadow: var(--shadow-notice);
    color: var(--text);
    font-family: var(--font-sans);
    font-size: 14px;
    line-height: 20px;

    :global {
      /* Behind another, only its edge shows. */
      &[data-expanded='false'][data-front='false'] > * {
        opacity: 0;
      }

      /* A failure is told by its words; the mark only makes them seen. */
      [data-icon] {
        display: none;
      }

      &[data-type='error'] [data-title] {
        color: var(--danger);
      }

      [data-content] {
        min-width: 0;
        flex: 1;
      }

      [data-title] {
        font-weight: 600;
      }

      [data-description] {
        color: var(--muted);
        font-size: 13px;
        font-variant-numeric: tabular-nums;
        line-height: 18px;
      }

      [data-button] {
        height: 36px;
        flex: none;
        padding-inline: 12px;
        border-radius: var(--radius-segment);
        background: var(--raised);
        font-weight: 600;
        transition: background-color var(--duration-color) ease;

        &:active {
          background: var(--line);
          transition-duration: 0s;
        }
      }

      @media (pointer: coarse) {
        [data-button] {
          height: 44px;
        }
      }

      @media (hover: hover) and (pointer: fine) {
        [data-button]:hover {
          background: var(--raised-hover);
        }
      }
    }
  }

  /* The rest is over: the clay it was drawn in comes to wherever you are. */
  :global(.notice-rest) {
    border-color: transparent;
    background: var(--clay);
    color: var(--canvas);

    :global {
      [data-title] {
        font-family: var(--font-numeral);
        font-size: 24px;
        font-weight: 900;
        line-height: 26px;
      }

      [data-description] {
        color: inherit;
      }

      [data-button],
      [data-button]:hover {
        background: var(--canvas);
        color: var(--text);
      }

      [data-button][data-cancel],
      [data-button][data-cancel]:hover {
        background: transparent;
        box-shadow: inset 0 0 0 1px currentColor;
        color: inherit;
      }

      [data-button]:active {
        opacity: 0.75;
      }
    }

    &:focus-visible,
    & :global(:focus-visible) {
      outline-color: var(--text);
    }
  }
</style>
