<script lang="ts" module>
  // Shapes from Lucide Icons. See LUCIDE-LICENSE.txt in this directory.
  const icons = {
    'arrow-left': ['m12 19-7-7 7-7', 'M19 12H5'],
    'arrow-right': ['M5 12h14', 'm12 5 7 7-7 7'],
    'chevron-left': ['m15 18-6-6 6-6'],
    'chevron-right': ['m9 18 6-6-6-6'],
    list: [
      'M3 5h.01',
      'M3 12h.01',
      'M3 19h.01',
      'M8 5h13',
      'M8 12h13',
      'M8 19h13',
    ],
    moon: [
      'M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6.5 6.5 0 0 0 8.268 8.268c.344-.215.825-.004.803.401',
    ],
    settings: [
      'M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915',
      [12, 12, 3],
    ],
    sun: [
      [12, 12, 4],
      'M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42',
    ],
    timer: ['M10 2h4', 'm12 14 3-3', [12, 14, 8]],
    trash: [
      'M3 6h18',
      'M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6',
      'M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2',
    ],
    'undo-2': [
      'M9 14 4 9l5-5',
      'M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5a5.5 5.5 0 0 1-5.5 5.5H11',
    ],
    x: ['M18 6 6 18', 'm6 6 12 12'],
  } satisfies Record<string, (string | [x: number, y: number, r: number])[]>

  export type IconName = keyof typeof icons
</script>

<script lang="ts">
  interface Props {
    name: IconName
    size: number
    class?: string
  }

  let { name, size, class: className }: Props = $props()
</script>

<svg
  aria-hidden="true"
  class={className}
  fill="none"
  focusable="false"
  height={size}
  stroke="currentColor"
  stroke-linecap="round"
  stroke-linejoin="round"
  stroke-width="2"
  viewBox="0 0 24 24"
  width={size}
>
  {#each icons[name] as shape, index (index)}
    {#if typeof shape === 'string'}
      <path d={shape} />
    {:else}
      <circle cx={shape[0]} cy={shape[1]} r={shape[2]} />
    {/if}
  {/each}
</svg>
