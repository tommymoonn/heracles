import {
  WorkoutTimer,
  type WorkoutTimerProps,
} from '../features/workout/components/WorkoutTimer'
import { AppShell } from './shell/AppShell'

export type AppProps = WorkoutTimerProps

export function App(props: AppProps) {
  return (
    <AppShell>
      <WorkoutTimer {...props} />
    </AppShell>
  )
}
