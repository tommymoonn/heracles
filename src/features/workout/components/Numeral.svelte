<script lang="ts" module>
  /** The one thing to read from across the room: a time, or the set to do. */
  export type TimerNumeral =
    Readonly<{ time: string }> | Readonly<{ set: number }>
</script>

<script lang="ts">
  let { numeral }: { numeral: TimerNumeral } = $props()

  const digits = $derived('time' in numeral ? numeral.time : `${numeral.set}`)
</script>

<span aria-hidden="true" data-numeral>
  {#if 'set' in numeral}<span data-numeral-word>Set</span>{/if}
  <!-- Fixed cells: a changing digit never moves its neighbours. -->
  {#each digits as character, index (index)}
    <span data-cell={character === ':' ? 'colon' : 'digit'}>{character}</span>
  {/each}
</span>
