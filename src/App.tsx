import { AppProviders } from './app/providers/AppProviders'
import { AppRouter } from './app/router/AppRouter'

/** Root SmartMart POS application shell. */
export default function App() {
  return (
    <AppProviders>
      <AppRouter />
    </AppProviders>
  )
}
