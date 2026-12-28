import { API_URL } from '../config.js'

export async function adminRequest(key, path, method = 'GET', data) {
  let response
  try {
    response = await fetch(API_URL + '/api/' + path, {
      method,
      cache: 'no-store',
      redirect: 'error',
      headers: { 'X-Admin-Key': key, 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    })
  } catch {
    throw new Error('Нет связи с сервером. Проверьте подключение и обновите список.')
  }
  const result = await response.json().catch(() => null)
  if (response.status === 403) {
    const error = new Error('Доступ запрещён. Проверьте ключ или запросите новый.')
    error.denied = true
    throw error
  }
  if (!response.ok || !result) {
    const detail = result?.detail
    if (typeof detail === 'string') throw new Error(detail)
    const message = detail?.[0]?.msg?.replace('Value error, ', '')
    throw new Error(message || 'Не удалось выполнить запрос. Проверьте данные.')
  }
  return result
}

export async function loadAdminData(key) {
  const session = await adminRequest(key, 'admin/session')
  const [events, centers] = await Promise.all(
    ['admin/events', 'centers'].map(path => adminRequest(key, path))
  )
  if (session.role === 'organization') return { events, centers, profile: session.profile }
  const [rules, intervals, organizations] = await Promise.all(
    ['admin/rules', 'admin/intervals', 'admin/organizations'].map(path => adminRequest(key, path))
  )
  return { events, centers, organizations, rules, intervals: intervals.versions, types: intervals.types }
}
