import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import '@fontsource/dm-sans/latin-400.css'
import '@fontsource/dm-sans/latin-500.css'
import '@fontsource/dm-sans/latin-600.css'
import '@fontsource/dm-sans/latin-700.css'

import { AppRouter } from './app/router'
import { createThemePreferenceController } from './features/settings/themePreference'
import './shared/styles/tokens.css'
import './shared/styles/global.css'
import './shared/styles/primitives.css'

const root = document.getElementById('root')

if (!root) {
  throw new Error('Heracles root element is missing')
}

const themePreferenceController = createThemePreferenceController()
themePreferenceController.applyInitialTheme()

createRoot(root).render(
  <StrictMode>
    <AppRouter themePreferenceController={themePreferenceController} />
  </StrictMode>,
)
