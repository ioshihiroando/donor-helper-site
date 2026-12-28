import side from '../side.png'

export function Row({ number, title, note, href, onClick }) {
  const Tag = href ? 'a' : 'button'
  return <Tag className="tile" href={href} onClick={onClick}
    target={href?.startsWith('https:') ? '_blank' : undefined} rel={href ? 'noopener noreferrer' : undefined}>
    <span className="ordinal">{String(number).padStart(2, '0')}</span>
    <span><strong>{title}</strong><small>{note}</small></span>
    <span aria-hidden="true">›</span>
  </Tag>
}

export function Layout({ title, back = 'Главная', href = '#/home', diary, assistant, onBack, children }) {
  return <div className="layout">
    {onBack ? <button className="return" onClick={onBack}>←  {back}</button> : <a className="return" href={href}>←  {back}</a>}
    <h1>{title}</h1>
    <div className="columns">
      <div className="stack">{children}</div>
      <aside className="helper">
        <img src={side} alt="" />
        <h2>{diary ? 'Личные записи' : 'Есть вопрос?'}</h2>
        <p>{diary ? 'История хранится на этом устройстве.' : 'Donor поможет найти нужный раздел.'}</p>
        <a href={assistant ? '#/info' : '#/donor'}>{assistant ? 'Открыть памятку' : 'Спросить Donor'}  →</a>
      </aside>
    </div>
  </div>
}
