<!--
  The icon of a tab in the bottom bar. It draws what its page is for: the
  timer's hand, or the lines of the list.
-->
<script lang="ts">
  import { EASE_OUT, prefersReducedMotion } from '../../shared/lib/motion'

  let { tab }: { tab: 'timer' | 'records' } = $props()

  // Shapes from Lucide Icons. See LUCIDE-LICENSE.txt in shared/ui.
  const shapes = {
    timer: {
      still: 'M10 2h4M4 14a8 8 0 1 0 16 0a8 8 0 1 0-16 0',
      drawn: ['m12 14 3-3'],
    },
    records: {
      still: 'M3 5h.01M3 12h.01M3 19h.01',
      drawn: ['M8 5h13', 'M8 12h13', 'M8 19h13'],
    },
  }

  const strokes: SVGPathElement[] = $state([])

  /** Dashed only while it plays: a round cap would show on an empty dash. */
  export function draw() {
    if (prefersReducedMotion()) return
    strokes.forEach((stroke, index) => {
      stroke.animate(
        { strokeDasharray: ['1 2', '1 2'], strokeDashoffset: [1.1, 0] },
        {
          delay: 60 + index * 70,
          duration: 300,
          easing: EASE_OUT,
          fill: 'backwards',
        },
      )
    })
  }
</script>

<svg
  aria-hidden="true"
  class="hidden flex-none mobile-down:block"
  fill="none"
  focusable="false"
  height="19"
  stroke="currentColor"
  stroke-linecap="round"
  stroke-linejoin="round"
  stroke-width="2"
  viewBox="0 0 24 24"
  width="19"
>
  <path d={shapes[tab].still} />
  {#each shapes[tab].drawn as d, index (d)}
    <path bind:this={strokes[index]} {d} pathLength="1" />
  {/each}
</svg>
