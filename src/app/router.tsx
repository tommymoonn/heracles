import { HashRouter, Navigate, useMatch } from 'react-router-dom'

import { App, type AppProps } from './App'

function SupportedAppRoute({ appProps }: { appProps: AppProps }) {
  const timerRoute = useMatch('/timer')
  const recordsRoute = useMatch('/records')
  const settingsRoute = useMatch('/settings')

  if (!timerRoute && !recordsRoute && !settingsRoute) {
    return <Navigate replace to="/timer" />
  }

  return <App {...appProps} />
}

export function AppRouter(appProps: AppProps) {
  return (
    <HashRouter
      future={{ v7_relativeSplatPath: true, v7_startTransition: true }}
    >
      <SupportedAppRoute appProps={appProps} />
    </HashRouter>
  )
}
