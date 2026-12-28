import { Layout, Row } from '../components/Layout.jsx'
import { Empty, ErrorState, Loading } from '../components/Status.jsx'
import { getCenter } from '../lib/api.js'
import { eventWhen, isUpcoming } from '../lib/format.js'
import { useAsync } from '../lib/useAsync.js'
import { conditions } from './Offers.jsx'

export default function CenterDetails({ id, events }) {
  const { data: center, status, error, reload } = useAsync(() => getCenter(id), [id])
  const here = (events.data ?? []).filter(e => String(e.center_id) === id && isUpcoming(e))
  return <Layout title={center?.name || 'Центр крови'} back="Центры крови" href="#/centers">
    {status === 'loading' && <Loading />}
    {error && <ErrorState error={error} onRetry={reload} />}
    {center && <>
      <p className="step">{center.city}　 /　Приём доноров</p>
      <div className="card stack">
        <h2>Условия приёма</h2>
        <strong>{conditions(center)}</strong>
        <p>{center.address}</p>
        <p className="subtle">Уточните часы приёма и требования на сайте учреждения перед визитом.</p>
      </div>
      {center.website_url && <a className="pill primary" href={center.website_url} target="_blank" rel="noreferrer">Официальный сайт  ↗</a>}
      <a className="pill" href={'#/new/' + id}>Я сдал кровь  ·  В дневник</a>
      <h2>Акции в центре</h2>
      {events.status === 'loading' && <Loading />}
      {events.error && <ErrorState error={events.error} onRetry={events.reload} />}
      {events.status === 'ok' && !here.length && <Empty text="Ближайших мероприятий нет." />}
      {here.map((e,i) => <Row key={e.id} number={i+1} title={e.title} note={eventWhen(e)} href={'#/events/'+e.id} />)}
    </>}
  </Layout>
}
