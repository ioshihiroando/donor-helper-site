import { Layout, Row } from '../components/Layout.jsx'
import { Empty, ErrorState, Loading } from '../components/Status.jsx'
import { eventWhen, isUpcoming, plural } from '../lib/format.js'

export function conditions(center) {
  if (center.appointment_required === false) return 'Можно без записи'
  if (center.appointment_required === true) return 'По предварительной записи'
  return 'Уточните условия в центре'
}

export default function Offers({ events, centers, showCenters, free }) {
  const source = showCenters ? centers : events
  const list = (source.data ?? []).filter(item => showCenters
    ? !free || item.appointment_required === false
    : isUpcoming(item))
  return <Layout title={showCenters ? free ? 'Без записи' : 'Центры крови' : 'Акции'}
    back={free ? 'Центры крови' : 'Главная'} href={free ? '#/centers' : '#/home'}>
    {showCenters ? <>
      <p className="step">ШАГ 3 ИЗ 3　 /　МОСКВА</p>
      <div className="filters">
        <a className={'pill' + (!free ? ' primary' : '')} href="#/centers" aria-current={!free ? 'page' : undefined}>Все</a>
        <a className={'pill' + (free ? ' primary' : '')} href="#/centers/free" aria-current={free ? 'page' : undefined}>
          {free && '✓ '}Можно без записи
        </a>
      </div>
    </> : <p className="step">ДОНОРСКИЕ АКЦИИ　 /　МОСКВА</p>}
    {source.status === 'loading' && <Loading />}
    {source.status === 'error' && <ErrorState error={source.error} onRetry={source.reload} />}
    {source.status === 'ok' && !list.length && <Empty text={showCenters
      ? 'Подходящих центров пока нет.' : 'Ближайших мероприятий нет.'} />}
    {showCenters && !!list.length && <p className="subtle">Найдено: {list.length} {plural(list.length,'центр','центра','центров')}</p>}
    {list.map((item,i) => <Row key={item.id} number={i+1}
      title={showCenters ? item.name : item.title}
      note={showCenters ? conditions(item) : eventWhen(item) + ' мск'}
      href={'#/' + (showCenters ? 'centers/' : 'events/') + item.id} />)}
    {showCenters && <p className="subtle">Проверьте условия перед поездкой.</p>}
  </Layout>
}
