import { useState } from 'react'
import Sheet from '../components/Sheet.jsx'
import { adminRequest, loadAdminData } from '../lib/adminApi.js'
import { dateLong, eventWhen } from '../lib/format.js'
import AdminForm from './AdminForm.jsx'
import '../styles/admin.css'

const sections = {
  events: ['Акции', 'акцию'],
  centers: ['Центры', 'центр'],
  rules: ['Памятки', 'памятку'],
  intervals: ['Интервалы', 'версию интервалов'],
}

function title(item) {
  return item.name || item.title || 'С ' + dateLong(item.valid_from)
}

function summary(section, item) {
  if (section === 'events') return eventWhen(item, true) + ' МСК'
  if (section === 'rules') return item.category + (item.is_active ? ' · Опубликована' : ' · Скрыта')
  if (section === 'centers') {
    const status = item.appointment_required == null ? 'Запись не уточнена'
      : item.appointment_required ? 'Запись обязательна' : 'Можно без записи'
    return item.city + ', ' + item.address + ' · ' + status
  }
  return item.valid_to ? 'По ' + dateLong(item.valid_to) : 'Без даты окончания'
}

export default function Admin() {
  const [key, setKey] = useState('')
  const [data, setData] = useState(null)
  const [section, setSection] = useState('events')
  const [editor, setEditor] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  function openEditor(item) {
    setError('')
    setMessage('')
    setEditor(item)
  }

  async function login(e) {
    e.preventDefault()
    const secret = e.currentTarget.elements.secret.value
    setBusy(true)
    setError('')
    try {
      await adminRequest(secret, 'admin/check')
      setData(await loadAdminData(secret))
      setKey(secret)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function reload() {
    setBusy(true)
    setError('')
    try {
      setData(await loadAdminData(key))
    } catch (err) {
      setData(null)
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function change(item, values) {
    const id = item.id ?? item.valid_from
    const method = !values ? 'DELETE' : id ? 'PUT' : 'POST'
    let path = section
    if (section === 'intervals') path = id ? 'admin/intervals' : 'donation-intervals/matrix'
    if (id) path += '/' + id
    if (!values && !window.confirm('Удалить «' + title(item) + '»? Отменить удаление нельзя.')) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      await adminRequest(key, path, method, values)
      setEditor(null)
      setMessage(values ? 'Изменения сохранены' : 'Запись удалена')
      await reload()
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  const back = <a href="#/home" className="accent">← Вернуться на сайт</a>
  if (!key) return <main className="admin admin-login">
    {back}
    <form className="admin-form card" onSubmit={login}>
      <h1>Панель администратора</h1>
      <label className="field">
        <span className="field__label">Ключ администратора</span>
        <input type="password" name="secret" autoComplete="off" required />
      </label>
      {error && <p className="accent" role="alert">{error}</p>}
      <button className="btn btn--primary" disabled={busy}>{busy ? 'Проверяем…' : 'Войти'}</button>
    </form>
  </main>

  const action = (editor?.id || editor?.valid_from ? 'Изменить ' : 'Добавить ') + sections[section][1]
  return <main className="admin">
    <div className="admin-row">
      {back}
      <button className="btn btn--outline" disabled={busy} onClick={() => {
        setKey('')
        setData(null)
        openEditor(null)
      }}>Выйти</button>
    </div>
    <h1>Панель администратора</h1>
    <nav className="admin-tabs" aria-label="Управление данными">
      {Object.entries(sections).map(([name, [label]]) =>
        <button key={name} className="btn" aria-pressed={section === name}
          onClick={() => { setSection(name); openEditor(null) }} disabled={busy}>{label}</button>)}
    </nav>
    <div className="admin-row">
      <h2>{sections[section][0]}</h2>
      <button className="btn btn--primary" disabled={!data || busy}
        onClick={() => openEditor({})}>+ Добавить {sections[section][1]}</button>
    </div>
    {message && <p role="status">{message}</p>}
    {!editor && error && <p role="alert" className="accent">{error}</p>}
    {!data && <button className="btn btn--outline" onClick={reload} disabled={busy}>Обновить список</button>}
    {data?.[section].length === 0 && <p className="muted">Записей пока нет.</p>}
    {data?.[section].map(item => <article className="card admin-row" key={item.id ?? item.valid_from}>
      <div><h3>{title(item)}</h3><p className="muted">{summary(section, item)}</p></div>
      <div className="admin-actions">
        <button className="btn btn--outline" disabled={busy} onClick={() => openEditor(item)}>Изменить</button>
        <button className="btn accent" disabled={busy} onClick={() => change(item)}>Удалить</button>
      </div>
    </article>)}
    {editor && <Sheet open title={action} onClose={() => { if (!busy) openEditor(null) }}>
      <AdminForm section={section} item={editor} data={data} busy={busy} error={error}
        onSave={values => change(editor, values)} />
    </Sheet>}
  </main>
}
