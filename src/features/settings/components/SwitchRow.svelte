<script lang="ts">
  import Switch from '../../../shared/ui/Switch.svelte'
  import SettingsRow from './SettingsRow.svelte'

  interface Props {
    id: string
    title: string
    description: string
    checked: boolean
    disabled?: boolean
    onchange: () => void
  }

  let {
    id,
    title,
    description,
    checked,
    disabled = false,
    onchange,
  }: Props = $props()
</script>

<SettingsRow {description} {id} {title}>
  <Switch
    aria-describedby="{id}-description"
    aria-labelledby="{id}-label"
    {checked}
    {disabled}
    {onchange}
  />
</SettingsRow>
