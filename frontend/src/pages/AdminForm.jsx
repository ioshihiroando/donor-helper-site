import { zonedDateIso, zonedTime } from '../lib/format.js'

function localTime(value) {
  return value ? zonedDateIso(value) + 'T' + zonedTime(value) : ''
}

function Field({ label, children, ...props }) {
  return <label className="field">
    <span className="field__label">{label}</span>
    {children || <input {...props} />}
  </label>
}

function Intervals({ types, item }) {
  return <>
    <Field label="Действует с" type="date" name="valid_from" defaultValue={item.valid_from} required />
    <Field label="По дату включительно" type="date" name="valid_to" defaultValue={item.valid_to || ''} />
    <p className="muted">Укажите интервалы в днях по официальному источнику. Раскройте каждый вид предыдущей донации и заполните сроки до следующих.</p>
    {types.map(previous => <details className="card" key={previous.code} open>
      <summary>После донации «{previous.name}»</summary>
      {types.map(next => <label className="admin-days" key={next.code}>
        {next.name}
        <input type="number" min="1" required name={previous.code + ':' + next.code}
          defaultValue={item.matrix?.[previous.code]?.[next.code]} />
      </label>)}
    </details>)}
  </>
}

export default function AdminForm({ section, item, data, onSave, busy, error }) {
  function submit(e) {
    e.preventDefault()
    const values = Object.fromEntries(new FormData(e.currentTarget))
    if (section === 'events') {
      if (!data.profile) values.organization_id = Number(values.organization_id) || null
      values.center_id = Number(values.center_id) || null
      values.starts_at += ':00+03:00'
      values.ends_at = values.ends_at ? values.ends_at + ':00+03:00' : null
      if (values.ends_at && values.ends_at <= values.starts_at) {
        window.alert('Окончание должно быть позже начала акции.')
        return
      }
    }
    if (section === 'centers') {
      values.appointment_required = JSON.parse(values.appointment_required)
    }
    if (section === 'rules') {
      values.is_active = values.is_active === 'on'
      values.sort_order = Number(values.sort_order)
    }
    if (section === 'intervals') {
      values.matrix = {}
      for (const previous of data.types) {
        const row = {}
        for (const next of data.types) {
          const field = previous.code + ':' + next.code
          row[next.code] = Number(values[field])
          delete values[field]
        }
        values.matrix[previous.code] = row
      }
      if (!window.confirm('Сохранить версию интервалов? Она влияет на расчёт даты следующей донации.')) return
    }
    for (const name of Object.keys(values)) {
      if (values[name] === '') values[name] = null
    }
    onSave(values)
  }

  return <form className="admin-form" onSubmit={submit}>
    {section === 'organizations' && <>
      <Field label="Название организации" name="name" defaultValue={item.name} maxLength={255} required />
      <Field label="Город" name="city" defaultValue={item.city || ''} maxLength={100} />
      <Field label="Адрес" name="address" defaultValue={item.address || ''} maxLength={500} />
      <Field label="Сайт" name="website_url" type="url" defaultValue={item.website_url || ''} maxLength={500} />
      <Field label="Об организации"><textarea name="description" rows={3} maxLength={3000} defaultValue={item.description || ''} /></Field>
    </>}
    {section === 'centers' && <>
      <Field label="Название центра" name="name" defaultValue={item.name} maxLength={255} required />
      <Field label="Город" name="city" defaultValue={item.city ?? 'Москва'} maxLength={100} required />
      <Field label="Адрес" name="address" defaultValue={item.address} maxLength={500} required />
      <Field label="Сайт центра" name="website_url" type="url" defaultValue={item.website_url || ''} />
      <Field label="Предварительная запись">
        <select name="appointment_required" defaultValue={String(item.appointment_required ?? null)}>
          <option value="null">Нет информации</option>
          <option value="false">Можно без записи</option>
          <option value="true">Запись обязательна</option>
        </select>
      </Field>
    </>}
    {section === 'events' && <>
      <Field label="Название акции" name="title" defaultValue={item.title} maxLength={255} required />
      {!data.profile && <Field label="Организатор (получит права на акцию)">
        <select name="organization_id" defaultValue={item.organization_id ?? ''}>
          <option value="">Только администратор</option>
          {data.organizations.map(o => <option key={o.id} value={o.id}>{o.name} · №{o.id}</option>)}
        </select>
      </Field>}
      <Field label="Описание"><textarea name="description" rows={3} defaultValue={item.description || ''} /></Field>
      <Field label="Центр крови (необязательно)">
        <select name="center_id" defaultValue={item.center_id ?? ''}>
          <option value="">Без привязки к центру</option>
          {data.centers.map(c => <option key={c.id} value={c.id}>{c.name} · {c.city}</option>)}
        </select>
      </Field>
      <Field label="Начало (МСК)" name="starts_at" type="datetime-local" defaultValue={localTime(item.starts_at)} required />
      <Field label="Окончание (МСК)" name="ends_at" type="datetime-local" defaultValue={localTime(item.ends_at)} />
      <Field label="Ссылка на запись" name="signup_url" type="url" defaultValue={item.signup_url || ''} />
    </>}
    {section === 'rules' && <>
      <Field label="Название памятки" name="title" defaultValue={item.title} maxLength={255} required />
      <Field label="Категория" name="category" defaultValue={item.category} maxLength={100} required />
      <Field label="Текст"><textarea rows={5} name="content" defaultValue={item.content} required /></Field>
      <Field label="Порядок в категории" name="sort_order" type="number" min="0" defaultValue={item.sort_order ?? 0} required />
      <label><input type="checkbox" name="is_active" defaultChecked={item.is_active ?? true} /> Показывать на сайте</label>
    </>}
    {section === 'intervals' && <Intervals types={data.types} item={item} />}
    {['rules', 'intervals'].includes(section) &&
      <Field label="Ссылка на источник" name="source_url" type="url" defaultValue={item.source_url || ''} />}
    {error && <p role="alert" className="accent">{error}</p>}
    {section === 'events' && <p className="muted">После сохранения акция сразу появится на сайте.</p>}
    <button className="btn btn--primary" disabled={busy}>{busy ? 'Сохраняем…' : 'Сохранить'}</button>
  </form>
}
