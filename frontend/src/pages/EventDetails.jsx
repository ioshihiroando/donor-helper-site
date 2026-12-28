import { Layout } from '../components/Layout.jsx'
import { ErrorState, Loading } from '../components/Status.jsx'
import { getEvent } from '../lib/api.js'
import { API_URL } from '../config.js'
import { eventWhen, isUpcoming } from '../lib/format.js'
import { useAsync } from '../lib/useAsync.js'

export default function EventDetails({ id, centers, calendar }) {
  const { data: event, error, reload, status } = useAsync(() => getEvent(id), [id])
  const center = centers.data?.find(c => c.id === event?.center_id)
  return <Layout title={calendar ? 'Календарь' : 'Событие'} back={calendar ? 'Событие' : 'Акции'}
    href={calendar ? '#/events/'+id : '#/offers'}>
    {status === 'loading' && <Loading />}
    {error && <ErrorState error={error} onRetry={reload} />}
    {event && <>
      <p className="step">{eventWhen(event, true)} мск</p>
      <div className="card stack">
        <h2>{event.title}</h2>
        {center && <a className="underline" href={'#/centers/'+center.id}>{center.name}, {center.address}</a>}
        {event.description && <p className="details__text">{event.description}</p>}
      </div>
      {isUpcoming(event) ? <>
        {calendar
          ? <a className="pill primary" href={API_URL+'/api/events/'+encodeURIComponent(id)+'/ics'} download>Скачать файл .ics  ↓</a>
          : <a className="pill primary" href={'#/calendar/'+id}>Добавить в календарь</a>}
        <p className="subtle">Добавление в календарь не оформляет запись.</p>
        {event.signup_url && <a className="pill" href={event.signup_url} target="_blank" rel="noreferrer">Записаться на сайте ↗</a>}
      </> : <p>Мероприятие уже прошло</p>}
    </>}
  </Layout>
}
