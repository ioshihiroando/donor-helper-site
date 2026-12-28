import { useState } from 'react'
import Sheet from '../components/Sheet.jsx'
import Icon from '../components/Icon.jsx'
import { adminRequest, loadAdminData } from '../lib/adminApi.js'
import { dateLong, eventWhen, isUpcoming } from '../lib/format.js'
import AdminForm from './AdminForm.jsx'
import gem from './admin-gem.svg'
import '../styles/admin.css'

const sections = {
  events: ['Акции', 'акцию', 'calendar'],
  centers: ['Центры', 'центр', 'pin'],
  organizations: ['Организации', 'организацию', 'home'],
  rules: ['Памятки', 'памятку', 'info'],
  intervals: ['Интервалы', 'версию интервалов', 'clock'],
}

function title(item) {
  return item.name || item.title || 'С ' + dateLong(item.valid_from)
}

function summary(section, item, data) {
  if (section === 'events') {
    const owner = data.organizations?.find(o => o.id === item.organization_id)
    return eventWhen(item, true) + ' МСК' + (owner ? ' · ' + owner.name : '')
  }
  if (section === 'organizations') {
    return [item.city, '№' + item.id, item.has_access ? 'Доступ активен' : 'Нет доступа'].filter(Boolean).join(' · ')
  }
  if (section === 'rules') return item.category + (item.is_active ? ' · Опубликована' : ' · Скрыта')
  if (section === 'centers') {
    const status = item.appointment_required == null ? 'Запись не уточнена'
      : item.appointment_required ? 'Запись обязательна' : 'Можно без записи'
    return item.city + ', ' + item.address + ' · ' + status
  }
  return item.valid_to ? 'По ' + dateLong(item.valid_to) : 'Без даты окончания'
}

function KeyDialog({ issued }) {
  const [notice, setNotice] = useState('')
  async function copy() {
    try {
      await navigator.clipboard.writeText(issued.key)
      setNotice('Ключ скопирован')
    } catch {
      setNotice('Выделите ключ и скопируйте вручную.')
    }
  }
  return <div className="admin-form">
    <strong>{issued.name}</strong>
    <p>Передайте ключ организации лично. После закрытия окна его можно только перевыпустить.</p>
    <input readOnly aria-label="Новый ключ" value={issued.key} onFocus={e => e.target.select()} />
    <button className="btn btn--primary" onClick={copy}>Скопировать ключ</button>
    <p role="status">{notice}</p>
  </div>
}

export default function Admin() {
  const [key, setKey] = useState('')
  const [data, setData] = useState(null)
  const [section, setSection] = useState('events')
  const [editor, setEditor] = useState(null)
  const [issued, setIssued] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [showKey, setShowKey] = useState(false)
  const profile = data?.profile
  const isOrg = section === 'organizations'
  const tabs = profile ? ['events', 'organizations'] : Object.keys(sections)

  function openEditor(item) {
    setError('')
    setMessage('')
    setEditor(item)
    setIssued(null)
  }

  function logout() {
    setKey('')
    setData(null)
    setSection('events')
    setShowKey(false)
    openEditor(null)
  }

  async function login(e) {
    e.preventDefault()
    const secret = e.currentTarget.elements.secret.value.trim()
    setBusy(true)
    setError('')
    try {
      setData(await loadAdminData(secret))
      setKey(secret)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function request(path, method, values) {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const result = await adminRequest(key, path, method, values)
      openEditor(null)
      if (result.key) setIssued({ name: editor.name, key: result.key })
      else setMessage(method === 'DELETE' ? (isOrg ? 'Доступ отключён' : 'Запись удалена') : 'Изменения сохранены')
      setData(await loadAdminData(key))
    } catch (err) {
      if (err.denied) logout()
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  function save(values) {
    const id = editor.id ?? editor.valid_from
    let path = isOrg ? 'admin/organizations' : section
    if (section === 'intervals') path = id ? 'admin/intervals' : 'donation-intervals/matrix'
    if (id) path += '/' + id
    if (!values && !window.confirm('Удалить «' + title(editor) + '»? Отменить удаление нельзя.')) return
    request(path, !values ? 'DELETE' : id ? 'PUT' : 'POST', values)
  }

  function manageKey(revoke) {
    if (editor.has_access && !window.confirm('Действующий ключ перестанет работать. Продолжить?')) return
    request('admin/organizations/' + editor.id + '/key', revoke ? 'DELETE' : 'POST')
  }

  const action = (editor?.id || editor?.valid_from ? 'Изменить ' : 'Добавить ') + sections[section][1]
  const alert = error && <p role="alert" className="accent">{error}</p>
  const rows = data?.[section] || []
  const groups = section === 'events' && rows.length ? [
    ['Предстоящие', rows.filter(item => isUpcoming(item))],
    ['Прошедшие', rows.filter(item => !isUpcoming(item)).reverse()],
  ] : [['', rows]]

  return <main className="admin">
    <div className="admin-wrap">
      <header className="admin-header">
        <a href="#/home" className="admin-brand" aria-label="Донор, вернуться на сайт">
          <img src={gem} alt="" />Донор
        </a>
        {key && <nav className="admin-tabs" aria-label="Разделы кабинета">
          {tabs.map(name => <button key={name} aria-pressed={section === name}
            onClick={() => { setSection(name); openEditor(null) }} disabled={busy}>
            <Icon name={sections[name][2]} size={20} />
            {profile ? (name === 'events' ? 'Мои акции' : 'Моя организация') : sections[name][0]}
          </button>)}
        </nav>}
        {key ? <button className="admin-exit" disabled={busy} onClick={logout}>Выйти ↗</button>
          : <a className="admin-exit" href="#/home">На сайт ↗</a>}
      </header>

      {!key ? <section className="admin-hero admin-login">
        <form className="admin-form" onSubmit={login}>
          <div className="admin-label">Панель управления</div>
          <h1>Вход в кабинет</h1>
          <label htmlFor="access">Введите ключ доступа</label>
          <div className="admin-secret">
            <input id="access" name="secret" type={showKey ? 'text' : 'password'} required autoComplete="off" />
            <button type="button" onClick={() => setShowKey(!showKey)}>{showKey ? 'Скрыть' : 'Показать'}</button>
          </div>
          {alert}
          <button className="btn btn--primary" disabled={busy}>{busy ? 'Проверяем…' : 'Войти →'}</button>
        </form>
        <img src={gem} alt="" />
      </section> : <>
        {profile ? <section className="admin-hero">
          <div>
            <div className="admin-label">Кабинет организации · №{profile.id}</div>
            <h1>{profile.name}</h1>
            <p>{[profile.city, profile.address].filter(Boolean).join(', ')}</p>
            {isOrg && <><p>{profile.description}</p><p>{profile.website_url}</p></>}
            <button className="btn btn--primary" disabled={busy} onClick={() => {
              setSection('organizations')
              openEditor(profile)
            }}>Редактировать профиль →</button>
          </div>
          <img src={gem} alt="" />
        </section> : <div className="admin-label">Панель администратора</div>}

        {message && <p role="status">{message}</p>}
        {!editor && alert}
        {!(profile && isOrg) && <>
          <div className="admin-row">
            <h1>{profile ? 'Мои акции' : sections[section][0]}</h1>
            <button className="btn btn--primary" disabled={busy} onClick={() => openEditor({})}>+ Добавить {sections[section][1]}</button>
          </div>
          {isOrg && <p className="muted">Создайте организацию, затем откройте её карточку, чтобы выдать ключ доступа.</p>}
          {!rows.length && <p className="admin-empty">{busy ? 'Загрузка…' : 'Записей пока нет.'}</p>}
          {groups.map(([label, items]) => items.length > 0 && <section key={label} className="admin-list">
            {label && <h2>{label}</h2>}
            {items.map((item, index) => <button key={item.id ?? item.valid_from} className="admin-item"
              onClick={() => openEditor(item)} disabled={busy}>
              <span>{String(index + 1).padStart(2, '0')}</span>
              <div><strong>{title(item)}</strong><small>{summary(section, item, data)}</small></div>
              <Icon name="chevron" size={18} />
            </button>)}
          </section>)}
        </>}
      </>}

      {issued && <Sheet open title="Ключ доступа" onClose={() => setIssued(null)}>
        <KeyDialog issued={issued} />
      </Sheet>}
      {editor && <Sheet open title={profile && isOrg ? 'Моя организация' : action}
        onClose={() => { if (!busy) openEditor(null) }}>
        {isOrg && editor.id && !profile && <div className="admin-keys">
          <button className="btn" disabled={busy} onClick={() => manageKey(false)}>
            {editor.has_access ? 'Перевыпустить ключ' : 'Выдать ключ'}
          </button>
          {editor.has_access && <button className="btn accent" disabled={busy} onClick={() => manageKey(true)}>Отключить доступ</button>}
        </div>}
        <AdminForm section={section} item={editor} data={data} busy={busy} error={error} onSave={save} />
        {!isOrg && (editor.id || editor.valid_from) && <button className="btn admin-delete" disabled={busy} onClick={() => save()}>Удалить</button>}
      </Sheet>}
    </div>
  </main>
}
