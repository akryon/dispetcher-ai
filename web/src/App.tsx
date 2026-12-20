import Operator from './pages/Operator'
import Phone from './pages/Phone'

export default function App() {
  const path = window.location.pathname
  if (path.startsWith('/phone') || path.startsWith('/112')) return <Phone />
  return <Operator />
}
