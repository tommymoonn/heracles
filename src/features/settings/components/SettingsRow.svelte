<script lang="ts">
  import type { Snippet } from 'svelte'

  interface Props {
    /** Its text is `{id}-label` and `{id}-description`, for the control. */
    id: string
    title: string
    description: string
    children: Snippet
  }

  let { id, title, description, children }: Props = $props()
</script>

<div data-settings-row>
  <div class="min-w-0">
    <strong id="{id}-label">{title}</strong>
    <p id="{id}-description">{description}</p>
  </div>
  {@render children()}
</div>
