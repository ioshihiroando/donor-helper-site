import { useState } from 'react'
import Icon from '../components/Icon.jsx'
import InstallBanner from '../components/InstallBanner.jsx'
import { dateLong, days, num } from '../lib/format.js'
import { buildNotifications } from '../lib/notifications.js'
import { DONATION_TYPE_CODES, FALLBACK_TYPE_NAMES, nextAllowed, toISO, typeName } from '../lib/rules.js'

import { Layout, Row } from '../components/Layout.jsx'

export default function Home({ store, matrix, events, centers, create, centerId }) {
  const { donations, totalVolume, addDonation, updateDonation, removeDonation, nextType, setNextType, readIds, markRead } = store
  const [editing, setEditing] = useState(null)
  const [view, setView] = useState(create ? 'form' : 'list')
  const [message, setMessage] = useState('')
  const types = matrix.data?.donation_types ?? DONATION_TYPE_CODES.map(code => ({ code, name: FALLBACK_TYPE_NAMES[code] }))
  const target = types.some(t => t.code === nextType) ? nextType : 'whole_blood'
  const next = nextAllowed(donations, matrix.data, target)
  const notifications = buildNotifications({ donations, next, events: events.data })
  const initialCenter = centers.data?.find(c => String(c.id) === centerId)?.name

  function finish(text) {
    setEditing(null)
    setView('list')
    setMessage(text)
    window.scrollTo(0,0)
  }

  function save(values) {
    if (editing) updateDonation(editing.id, values)
    else addDonation(values)
    if (create) window.location.replace('#/diary')
    else finish(editing ? 'Изменения сохранены' : 'Донация добавлена')
  }

  function edit(entry) {
    setEditing(entry)
    setView('form')
    window.scrollTo(0,0)
  }

  if (view === 'delete') return <Layout title="Удаление" diary back="Изменить запись" onBack={() => setView('form')}>
    <h2>Удалить донацию за {dateLong(editing.date)}?</h2>
    <p className="subtle">Восстановить запись не получится.</p>
    <button className="pill primary" onClick={() => setView('form')}>Оставить запись</button>
    <button className="pill danger" onClick={() => { removeDonation(editing.id); finish('Запись удалена') }}>Удалить</button>
  </Layout>

  if (view === 'form') return <Layout title={editing ? 'Изменить запись' : 'Новая донация'}
    diary back="Дневник" href="#/diary" onBack={create ? undefined : () => finish('')}>
    <DonationForm types={types} initial={editing} initialCenter={initialCenter} centers={centers.data} onSubmit={save} />
    {editing && <button className="pill danger" onClick={() => setView('delete')}>Удалить запись</button>}
  </Layout>

  return <Layout title="Дневник" diary>
    <p className="subtle">История на этом устройстве</p>
    <a className="pill primary" href="#/new">＋ Добавить донацию</a>
    {message && <p role="status">{message}</p>}
    {!donations.length && <p className="subtle">Пока нет записей.</p>}
    {donations.map((d,i) => <Row key={d.id} number={donations.length-i} title={typeName(d.type,types)}
      note={[dateLong(d.date), d.center, d.volume ? d.volume+' мл' : ''].filter(Boolean).join(' · ')}
      onClick={() => edit(d)} />)}
    <details>
      <summary>До следующей сдачи · Сдано всего {num(totalVolume)} мл</summary>
      <NextCard next={next} matrix={matrix} hasDonations={!!donations.length}
        onRecord={() => edit(null)} picker={<TargetPicker types={types} value={target} onChange={setNextType} />} />
    </details>
    <details onToggle={e => { if (e.currentTarget.open) markRead(notifications.map(n => n.id)) }}>
      <summary>Уведомления · {notifications.filter(n => !readIds.includes(n.id)).length}</summary>
      <div className="notif-list">
        {notifications.map(n => <Notification key={n.id} n={n} unread={!readIds.includes(n.id)} />)}
      </div>
    </details>
    <InstallBanner />
  </Layout>
}

function NextCard({ next, matrix, hasDonations, onRecord, picker }) {
  if (!hasDonations) {
    return (
      <section className="next-card">
        <p className="next-card__label">До следующей сдачи</p>
        <p className="next-card__empty">Запишите свою сдачу — и мы посчитаем, когда ориентировочно можно прийти снова.</p>
        <button className="link-btn" onClick={onRecord}>Записать первую сдачу</button>
      </section>
    )
  }

  if (next?.unavailable) {
    const loading = matrix.status === 'loading'
    return (
      <section className="next-card" aria-live="polite">
        <p className="next-card__label">До следующей сдачи</p>
        {picker}
        <p className="next-card__empty">
          {loading ? 'Загружаем правила интервалов…' : 'Расчёт временно недоступен: не удалось загрузить правила интервалов с сервера.'}
        </p>
        {!loading && <button className="link-btn" onClick={matrix.reload}>Повторить</button>}
      </section>
    )
  }

  return (
    <section className="next-card" aria-live="polite">
      <NextBody next={next} picker={picker} />
      <Progress next={next} />
      <RulesNote matrix={matrix} next={next} />
    </section>
  )
}

function NextBody({ next, picker, caption = 'До следующей сдачи' }) {
  const ready = next.daysLeft === 0
  return (
    <>
      <p className="next-card__label">{caption}</p>
      {picker}
      {ready ? (
        <p className="next-card__ready">Можно сдавать</p>
      ) : (
        <p className="next-card__big">
          <span className="next-card__num">{next.daysLeft}</span>
          <span className="next-card__unit">{days(next.daysLeft)}</span>
        </p>
      )}
      <p className="next-card__date">
        {ready ? 'Минимальный интервал прошёл' : `Ориентировочно с ${dateLong(next.date)}`}
      </p>
    </>
  )
}

// BUG-2: пользователь выбирает, что планирует сдавать в следующий раз
function TargetPicker({ types, value, onChange }) {
  return (
    <label className="target">
      <span className="target__label">Что планируете сдавать</span>
      <select className="target__select" value={value} onChange={(e) => onChange(e.target.value)}>
        {types.map((t) => (
          <option key={t.code} value={t.code}>{t.name}</option>
        ))}
      </select>
    </label>
  )
}

function Progress({ next }) {
  const p = Math.min(1, Math.max(0, (next.total - next.daysLeft) / next.total))
  return (
    <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(p * 100)}>
      <div className="progress__bar" style={{ width: `${p * 100}%` }} />
    </div>
  )
}

function RulesNote({ matrix, next }) {
  const m = matrix.data
  return (
    <div className="next-card__note">
      {next.afterValidTo && <p>Правила могут измениться после {dateLong(m.valid_to)} — проверьте дату ближе к сдаче.</p>}
      {matrix.status === 'stale' && <p>Нет связи с сервером: используются правила, загруженные ранее.</p>}
      <p>
        Расчёт по правилам, действующим с {dateLong(m.valid_from)}
        {m.source_url && (
          <>
            {' · '}
            <a href={m.source_url} target="_blank" rel="noopener noreferrer">источник</a>
          </>
        )}
        . Допуск к донации определяет врач.
      </p>
    </div>
  )
}

function DonationForm({ types, initial, initialCenter, centers, onSubmit }) {
  const [custom, setCustom] = useState(initial?.center)
  const center = custom ?? initialCenter ?? ""
  const today = toISO(new Date())
  const [date, setDate] = useState(initial?.date ?? today)
  const [type, setType] = useState(initial?.type ?? 'whole_blood')
  const [volume, setVolume] = useState(initial ? String(initial.volume || '') : '450')
  const [error, setError] = useState('')

  const pickType = (code) => {
    setType(code)
    setVolume(code === 'whole_blood' ? '450' : '') // объём компонентов — по справке
    setError('')
  }

  const submit = (e) => {
    e.preventDefault()
    if (!date) return setError('Укажите дату сдачи')
    if (date > today) return setError('Дата сдачи не может быть в будущем')
    const v = Number(volume)
    if (!v || v < 1 || v > 1000) return setError('Укажите объём от 1 до 1000 мл')
    onSubmit({ date, type, center: center.trim(), volume: v })
  }

  return (
    <form className="form" onSubmit={submit} noValidate>
      <label className="field">
        <span className="field__label">Дата сдачи</span>
        <input type="date" value={date} max={today} onChange={(e) => { setDate(e.target.value); setError('') }} required />
      </label>

      <label className="field">
        <span className="field__label">Вид донации</span>
        <select value={type} onChange={e => pickType(e.target.value)}>
          {types.map(t => <option key={t.code} value={t.code}>{t.name}</option>)}
        </select>
      </label>
      <label className="field">
        <span className="field__label">Учреждение</span>
        <input value={center} list="institutions" placeholder="Введите название" maxLength={255}
          onChange={e => setCustom(e.target.value)} />
        <datalist id="institutions">
          {centers?.map(c => <option key={c.id} value={c.name} />)}
        </datalist>
      </label>



      <label className="field">
        <span className="field__label">Сколько сдано, мл</span>
        <span className="input-suffix">
          <input type="number" inputMode="numeric" min="1" max="1000" value={volume} onChange={(e) => { setVolume(e.target.value); setError('') }} />
          <span>мл</span>
        </span>
        <span className="field__hint">Объём указан в справке центра крови.</span>
      </label>

      {error && <p className="form__error" role="alert">{error}</p>}

      <button className="pill primary" type="submit">{initial ? 'Сохранить изменения' : 'Сохранить'}</button>
      <p className="form__privacy">Данные хранятся только на этом устройстве и никуда не отправляются.</p>
    </form>
  )
}

const NOTIF_ICON = { event: 'calendar', saved: 'check', prepare: 'drop', ready: 'drop' }

function Notification({ n, unread }) {
  const accent = n.kind === 'event' || n.kind === 'ready'
  const Tag = n.href ? 'a' : 'article'
  return (
    <Tag className={'card notif' + (accent ? ' notif--accent' : '')} href={n.href}>
      <span className={'notif__icon' + (accent ? ' is-accent' : '')}>
        <Icon name={NOTIF_ICON[n.kind]} />
      </span>
      <div className="notif__body">
        <h3>{n.title}</h3>
        <p>{n.text}</p>
        {n.when && <time>{n.when}</time>}
      </div>
      {unread && <span className="notif__dot" aria-label="новое" />}
    </Tag>
  )
}
