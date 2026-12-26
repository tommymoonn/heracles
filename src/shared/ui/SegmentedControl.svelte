<!-- A choice of views: names, with a chiselled line under the current one. -->
<script lang="ts" generics="T extends string">
  interface Props {
    label: string
    name: string
    options: readonly { value: T; label: string }[]
    value: T
  }

  let { label, name, options, value = $bindable() }: Props = $props()

  /** `gap-5`, for the mark's own arithmetic. */
  const GAP_PX = 20

  // Arrow-key changes are keyboard actions: the mark jumps instead of sliding.
  let instant = $state(false)
  const selected = $derived(
    options.findIndex((option) => option.value === value),
  )
</script>

<!-- Only watches how its radios are used; they do the work. -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<fieldset
  class="relative m-0 grid min-w-0 auto-cols-fr grid-flow-col items-center gap-5 border-0 p-0"
  onkeydown={() => (instant = true)}
  onpointerdown={() => (instant = false)}
>
  <legend class="sr-only">{label}</legend>
  <span
    aria-hidden="true"
    class={[
      'absolute bottom-1 left-0 h-[5px] bg-clay [clip-path:polygon(0_0,100%_20%,97%_80%,2%_100%)] forced-colors:[forced-color-adjust:none] forced-colors:bg-[CanvasText]',
      {
        'transition-transform duration-(--duration-seg) ease-in-out motion-reduce:transition-none':
          !instant,
      },
    ]}
    style:transform="translateX(calc({selected} * (100% + {GAP_PX}px)))"
    style:width="calc((100% - {(options.length - 1) * GAP_PX}px) / {options.length})"
  ></span>
  {#each options as option (option.value)}
    <label class="group relative inline-grid min-w-0 cursor-pointer">
      <input
        bind:group={value}
        class="peer absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
        {name}
        type="radio"
        value={option.value}
      />
      <span
        class="pointer-events-none grid min-h-11 place-items-center rounded-segment text-[15px] font-button whitespace-nowrap text-muted transition-colors duration-(--duration-color) group-hover:text-text peer-checked:text-text peer-focus-visible:outline-2 peer-focus-visible:outline-focus peer-focus-visible:outline-offset-[2px]"
      >
        {option.label}
      </span>
    </label>
  {/each}
</fieldset>
