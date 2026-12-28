import logo from '../logo.png'

const items = [
  ['home', 'Главная', 'M3 10 12 3l9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z'],
  ['info', 'Памятка', 'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14'],
  ['centers', 'Центры', 'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0ZM9 10h6m-3-3v6'],
  ['offers', 'Акции', 'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM7 3v4m10-4v4M3 10h18m-12 5 2 2 4-4'],
  ['diary', 'Дневник', 'M6 3h14v18H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM8 3v18m4-13h5m-5 4h4'],
]

export default function Nav({ current }) {
  return <header className="topbar">
    <a className="brand" href="#/home"><img src={logo} alt="" />Донор</a>
    <nav aria-label="Основное меню">
      {items.map(([key, label, path]) => <a key={key} href={'#/' + key}
        aria-current={key === current ? 'page' : undefined}>
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d={path} />
        </svg>
        {label}
      </a>)}
    </nav>
    <a href="#/donor" className="ai-link">✦  Donor AI</a>
  </header>
}
