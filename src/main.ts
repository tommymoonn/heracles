import { mount } from 'svelte'
import App from './app/App.svelte'
import { preferences } from './features/settings/preferences.svelte'
import './shared/styles/app.css'

const root = document.getElementById('root')
if (!root) throw new Error('Heracles root element is missing')

preferences.applyTheme()
mount(App, { target: root })
