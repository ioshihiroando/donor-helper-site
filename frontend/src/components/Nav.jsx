import logo from '../logo.png'

const items = [
  ['home', '⌂', 'Главная'], ['info', '≡', 'Памятка'], ['centers', '◎', 'Центры'],
  ['offers', '◇', 'Акции'], ['diary', '▤', 'Дневник'],
]

export default function Nav({ current }) {
  return <header className="topbar">
    <a className="brand" href="#/home"><img src={logo} alt="" />Донор</a>
    <nav aria-label="Основное меню">
      {items.map(([key, icon, label]) => <a key={key} href={'#/' + key}
        aria-current={key === current ? 'page' : undefined}>
        <span aria-hidden="true">{icon}</span>{label}
      </a>)}
    </nav>
    <a href="#/donor" className="ai-link">✦  Donor AI</a>
  </header>
}
