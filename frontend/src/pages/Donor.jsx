import { useEffect, useRef, useState } from 'react'
import { Layout } from '../components/Layout.jsx'
import { askDonor } from '../lib/api.js'

// История живёт в PublicApp, чтобы после перехода к статье можно было вернуться.
export function useChat() {
  const [history, setHistory] = useState([])
  const [draft, setDraft] = useState('')
  const [pending, setPending] = useState('')
  const [error, setError] = useState('')

  async function send(event) {
    event.preventDefault()
    const question = draft.trim()
    if (pending || question.length < 3) return
    setError('')
    setPending(question)
    try {
      const reply = await askDonor(question)
      setHistory(prev => [...prev, { question, ...reply }])
      setDraft('')
    } catch {
      setError('Не удалось получить ответ. Попробуйте отправить вопрос ещё раз.')
    } finally {
      setPending('')
    }
  }
  return { history, draft, setDraft, pending, error, send }
}

export default function Donor({ chat }) {
  const { history, draft, setDraft, pending, error, send } = chat
  const latest = useRef(null)
  useEffect(() => {
    latest.current?.scrollIntoView({ block: 'nearest' })
  }, [history, pending])

  return <Layout title="Donor AI" assistant>
    <p className="step">ИИ-помощник</p>
    {!history.length && !pending && <p>Задайте вопрос о донорстве или подготовке к визиту.</p>}
    <div className="stack" role="log" aria-label="Ответы помощника">
      {history.map(({ question, answer, links, sources }, i) =>
        <div className="stack chat-turn" key={i} ref={i === history.length - 1 && !pending ? latest : null}>
          <div className="bubble">{question}</div>
          <div className="card chat-answer">{answer}</div>
          {links.map(({ title, url }, j) =>
            <a key={j} className="pill primary" href={url}>{title} →</a>)}
          {sources.map(({ title, url }, j) =>
            <a key={j} className="source-link" href={url} target="_blank" rel="noopener noreferrer">
              Источник — {title} ↗
            </a>)}
        </div>)}
      {pending && <div className="stack chat-turn" ref={latest}>
        <div className="bubble">{pending}</div><p>Ищу ответ…</p>
      </div>}
    </div>
    {error && <p role="alert">{error}</p>}
    <form className="stack field" onSubmit={send}>
      <label htmlFor="question">Ваш вопрос</label>
      <input id="question" value={draft} onChange={e => setDraft(e.target.value)}
        placeholder="Можно прийти без записи?" minLength={3} maxLength={500} disabled={!!pending} required />
      <button className="pill primary" disabled={!!pending || draft.trim().length < 3}>Отправить</button>
    </form>
    <p className="subtle">Не указывайте персональные данные. Вопросы допуска решает врач.</p>
    <a className="subtle" href="#/centers/free">Показать центры без записи →</a>
  </Layout>
}
