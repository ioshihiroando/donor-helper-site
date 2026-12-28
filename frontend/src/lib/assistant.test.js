import { afterEach, expect, test, vi } from 'vitest'
import { askDonor } from './api.js'

afterEach(() => vi.unstubAllGlobals())

function mockChat(payload) {
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => payload })))
}

test('статьи отделены от внешних источников', async () => {
  const article = { title: 'Тема', url: '#/info/3' }
  const source = { title: 'Сайт', url: 'https://example.org/' }
  mockChat({ answer: 'Ответ', links: [article, source, null], sources: [source, article] })
  const result = await askDonor('Вопрос')
  expect(result.links).toEqual([article])
  expect(result.sources).toEqual([source])
  const [url, options] = fetch.mock.calls[0]
  expect(url.pathname).toBe("/api/assistant/chat")
  expect(options).toMatchObject({ method: "POST", body: JSON.stringify({ message: "Вопрос" }) })
})

test.each([{}, { links: [] }])('без статей кнопки не нужны %j', async fields => {
  mockChat({ answer: 'Ответ', ...fields })
  expect((await askDonor('Вопрос')).links).toEqual([])
})
