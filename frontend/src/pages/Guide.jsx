import { Layout, Row } from '../components/Layout.jsx'
import ruby from '../ruby.png'

export function Landing() {
  return <>
    <section className="hero">
      <img src={ruby} alt="" />
      <div>
        <b>ПЕРВАЯ ДОНАЦИЯ</b>
        <h1>Как сдать кровь</h1>
        <p>От подготовки до визита в центр.</p>
        <div className="hero-actions">
          <a className="pill primary" href="#/info">Как всё проходит   →</a>
          <a href="#/centers">Выбрать центр  ↗</a>
        </div>
      </div>
    </section>
    <h2 className="quick-title">Быстрый доступ</h2>
    <div className="quick">
      <Row href="#/centers" number={1} title="Найти центр" note="Условия приёма" />
      <Row href="#/diary" number={2} title="Открыть дневник" note="Добавить донацию" />
      <Row href="#/offers" number={3} title="Посмотреть акции" note="События в Москве" />
    </div>
  </>
}

const procedure = [
  ['Регистрация', 'Заполните анкету в центре.'],
  ['Анализ и осмотр', 'Врач решит вопрос о допуске.'],
  ['Сдача крови', 'Следуйте указаниям персонала.'],
  ['После процедуры', 'Отдохните и получите справку.'],
]
const preparation = [
  ['Накануне', 'Исключите жирное и жареное.'],
  ['Утром', 'Легко позавтракайте.'],
  ['Перед выходом', 'Если нездоровится, останьтесь дома.'],
]

export function Guide({ prepare }) {
  const url = 'https://donor.blood.ru/how-donor/' + (prepare ? 'preparation-donation.php' : 'donation-process.php')
  return <Layout title={prepare ? 'Подготовка' : 'Как проходит донация'}
    back={prepare ? 'Как проходит донация' : 'Главная'} href={prepare ? '#/info' : '#/home'}>
    <p className="step">{prepare ? 'ШАГ 2 ИЗ 3　 /　ПАМЯТКА' : 'ШАГ 1 ИЗ 3　 /　ПРОЦЕДУРА'}</p>
    {(prepare ? preparation : procedure).map(([title, note], i) =>
      <Row key={title} number={i+1} title={title} note={note} href={url} />)}
    <a className="pill primary" href={prepare ? '#/centers' : '#/prepare'}>
      {prepare ? 'Выбрать центр' : 'Как подготовиться'}   →
    </a>
    <a className="pill" href={url} target="_blank" rel="noreferrer">Памятка НМИЦ гематологии  ↗</a>
    <a className="subtle" href="#/rules">Все памятки и частые вопросы →</a>
  </Layout>
}

export function Donor() {
  return <Layout title="Donor" assistant>
    <p className="step">ИИ-ПОМОЩНИК　 /　ПРИМЕР ДИАЛОГА</p>
    <div className="bubble">Можно прийти без записи?</div>
    <div className="card">Откройте «Центры» и выберите «Можно без записи». Перед визитом проверьте условия на сайте учреждения.</div>
    <a className="pill primary" href="#/centers/free">Показать центры без записи</a>
    <p className="subtle">Вопросы допуска решает врач.</p>
  </Layout>
}
