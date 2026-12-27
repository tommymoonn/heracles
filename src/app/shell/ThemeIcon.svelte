<!-- A sun that turns into a moon: the theme the button leads to. -->
<script lang="ts">
  let { theme }: { theme: 'light' | 'dark' } = $props()

  const id = $props.id()
  /** Cuts the moon's horns off along a line, where they would run too far. */
  const TRIM = 'M-3.23-12.77 36.77 27.23 56.77 7.23 16.77-32.77Z'
  const area = { x: -12, y: -12, width: 48, height: 48 }
</script>

<svg
  aria-hidden="true"
  class="overflow-visible"
  fill="none"
  focusable="false"
  height="18"
  stroke="currentColor"
  stroke-linecap="round"
  stroke-width="2"
  viewBox="0 0 24 24"
  width="18"
>
  <!-- The svg itself presses in, so the morph has a layer of its own. -->
  <g class={['morph', { moon: theme === 'dark' }]} data-morph>
    <mask id="{id}-disc" maskUnits="userSpaceOnUse" {...area}>
      <path d="M-12-12h48v48h-48z" fill="#fff" stroke="none" />
      <circle class="bite" cx="17" cy="7" fill="#000" r="5.6" stroke="none" />
      <path class="bite" d={TRIM} fill="#000" stroke="none" />
    </mask>
    <mask id="{id}-bite" maskUnits="userSpaceOnUse" {...area}>
      <circle class="hole" cx="12" cy="12" fill="#fff" r="4.4" stroke="none" />
      <path class="bite" d={TRIM} fill="#000" stroke="none" />
    </mask>
    <g class="turn">
      <path
        class="rays"
        d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"
      />
      <g mask="url(#{id}-disc)">
        <circle class="disc" cx="12" cy="12" r="4" />
      </g>
      <g mask="url(#{id}-bite)">
        <circle class="bite" cx="17" cy="7" r="6" />
      </g>
    </g>
  </g>
</svg>

<style>
  /*
   * One number, from 0 for the sun to 1 for the moon, sets every part. Pressing
   * again turns it round from wherever it is, so no part can fall out of step.
   */
  @property --moon {
    syntax: '<number>';
    inherits: true;
    initial-value: 0;
  }

  .morph {
    --moon: 0;

    /* A spring with damping 0.7: a little too far, then back. */
    transition: --moon 500ms
      linear(
        0,
        0.061,
        0.2,
        0.371,
        0.541,
        0.692,
        0.815,
        0.907,
        0.972,
        1.013,
        1.036,
        1.045,
        1.045,
        1.041,
        1.033,
        1.025,
        1.018,
        1.011,
        1.006,
        1.003,
        1,
        0.999,
        0.998,
        0.998,
        1
      );
  }

  .moon {
    --moon: 1;
  }

  :is(g, circle, path) {
    transform-box: view-box;
    transform-origin: 12px 12px;
  }

  /* The sun looks the same after a quarter turn, so the whole can turn. */
  .turn {
    transform: rotate(calc((var(--moon) - 1) * 90deg));
  }

  .disc {
    r: calc(4px + var(--moon) * 5px);
  }

  .hole {
    r: calc(4.4px + var(--moon) * 5px);
  }

  .bite {
    transform: translate(
      calc((1 - var(--moon)) * 7px),
      calc((var(--moon) - 1) * 7px)
    );
  }

  .rays {
    opacity: calc(1 - var(--moon) * 2.5);
    transform: scale(calc(1 - var(--moon) * 0.5));
  }

  :global([data-input='keys']) .morph {
    transition: none;
  }

  @media (prefers-reduced-motion: reduce) {
    .morph {
      transition: none;
    }
  }
</style>
