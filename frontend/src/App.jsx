import { useEffect, useState } from 'react'
import { Landing, Guide } from './pages/Guide.jsx'
import Donor, { useChat } from './pages/Donor.jsx'
import Nav from './components/Nav.jsx'
import CenterDetails from './pages/CenterDetails.jsx'
import EventDetails from './pages/EventDetails.jsx'
import Home from './pages/Home.jsx'
import Info from './pages/Info.jsx'
import Offers from './pages/Offers.jsx'
import Admin from './pages/Admin.jsx'
import { getCenters, getEvents } from './lib/api.js'
import { useAsync } from './lib/useAsync.js'
import { useDonorStore } from './lib/useDonorStore.js'
import { useMatrix } from './lib/useMatrix.js'

// Hash-роутинг: #/home, #/info, #/offers, #/centers/:id, #/events/:id.
// Работает на GitHub Pages без настройки сервера.
function parseHash() {
  const [page = 'home', id] = window.location.hash.replace(/^#\/?/, '').split('/')
  if (page === 'info' && id) return { page: 'rules', id }
  if (['home', 'info', 'offers', 'admin', 'rules', 'prepare', 'donor', 'diary'].includes(page)) return { page }
  if (page === 'centers' || page === 'new' || (['calendar','events'].includes(page) && id)) return { page, id }
  return { page: 'home' }
}

function useRoute() {
  const [route, setRoute] = useState(parseHash)
  useEffect(() => {
    const on = () => {
      setRoute(parseHash())
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  return route
}

export default function App() {
  const route = useRoute()
  if (route.page === 'admin') return <Admin />
  return <PublicApp route={route} />
}

function PublicApp({ route }) {
  const chat = useChat()
  const store = useDonorStore()
  const matrix = useMatrix()
  // мероприятия и центры нужны на нескольких экранах — грузим один раз
  const events = useAsync(getEvents)
  const centers = useAsync(getCenters)

  const { page, id } = route
  const active = { events: 'offers', calendar: 'offers', prepare: 'info', rules: 'info', new: 'diary' }
  const listing = page === 'centers' && (!id || id === 'free')
  return (
    <div className="app">
      <Nav current={active[page] || page} />
      <main key={page + ':' + (id || '')}>
        {page === 'home' && <Landing />}
        {['info', 'prepare'].includes(page) && <Guide prepare={page === 'prepare'} />}
        {page === 'rules' && <Info articleId={id} />}
        {page === 'donor' && <Donor chat={chat} />}
        {(page === 'offers' || listing) &&
          <Offers events={events} centers={centers} showCenters={listing} free={id === 'free'} />}
        {page === 'centers' && !listing && <CenterDetails id={id} events={events} />}
        {['events', 'calendar'].includes(page) &&
          <EventDetails id={id} calendar={page === 'calendar'} centers={centers} />}
        {['diary', 'new'].includes(page) &&
          <Home store={store} matrix={matrix} events={events} centers={centers} centerId={id} create={page === 'new'} />}
      </main>
    </div>
  )
}
