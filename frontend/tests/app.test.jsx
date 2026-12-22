import { afterEach, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import App from '../src/App'
import { request } from '../src/services/api'

const user = { id: 'u1', full_name: 'Sample Reader', email: 'reader@example.com', created_at: '2026-01-01' }
const token = { access_token: 'test-token', user }
const stats = { document_count: 1, conversation_count: 2, question_count: 3, chunk_count: 10,
  recent_documents: [], recent_conversations: [] }
const doc = { id: 'd1', name: 'sample.pdf', page_count: 2, size: 500, uploaded_at: '2026-01-01', status: 'ready' }

function reply(data, status = 200) {
  return { ok: status < 400, status, json: async () => data }
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  localStorage.clear()
  window.history.replaceState({}, '', '/')
})

function open(path, routes) {
  window.history.replaceState({}, '', path)
  const call = vi.fn(async (url, options) => routes(url, options) ?? reply({ detail: 'Unexpected request' }, 500))
  vi.stubGlobal('fetch', call)
  render(<App />)
  return call
}

test('protects a private route, signs in, shows real dashboard statistics and signs out', async () => {
  const fetcher = open('/dashboard', url => {
    if (url.endsWith('/refresh')) return reply({ detail: 'Session expired' }, 401)
    if (url.endsWith('/login')) return reply(token)
    if (url.endsWith('/dashboard')) return reply(stats)
    if (url.endsWith('/logout')) return reply(null, 204)
  })
  const submit = await screen.findByRole('button', { name: 'Sign in', exact: true })
  fireEvent.change(screen.getByLabelText('Email address'), { target: { value: user.email } })
  fireEvent.change(screen.getByLabelText('Password', { exact: true }), { target: { value: 'Password12345' } })
  fireEvent.click(screen.getByRole('button', { name: 'Show password' }))
  expect(screen.getByLabelText('Password', { exact: true }).type).toBe('text')
  fireEvent.click(submit)
  expect(await screen.findByText('Indexed chunks', {}, { timeout: 4000 })).toBeTruthy()
  expect(screen.getByText('10')).toBeTruthy()
  const dashboardCall = fetcher.mock.calls.find(([url]) => url === '/api/dashboard')
  expect(dashboardCall[1].headers.get('Authorization')).toBe('Bearer test-token')
  fireEvent.click(screen.getByText(user.full_name))
  fireEvent.click(screen.getByRole('button', { name: 'Sign out' }))
  expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeTruthy()
})

test('submits the registration form and sends the user to sign in', async () => {
  const fetcher = open('/register', url => {
    if (url.endsWith('/refresh')) return reply({ detail: 'Session expired' }, 401)
    if (url.endsWith('/register')) return reply(user, 201)
  })
  await screen.findByRole('heading', { name: 'Create an account' })
  for (const [label, value] of [['Full name', 'Sample Reader'], ['Email address', user.email],
    ['Password', 'Password12345'], ['Confirm password', 'Password12345']]) {
    fireEvent.change(screen.getByLabelText(label, { exact: true }), { target: { value } })
  }
  fireEvent.click(screen.getByRole('button', { name: 'Create account' }))
  await screen.findByRole('heading', { name: 'Sign in' })
  const registration = fetcher.mock.calls.find(([url]) => url.endsWith('/register'))
  expect(JSON.parse(registration[1].body).confirm_password).toBe('Password12345')
})

test('restores a saved conversation and searches document text by meaning', async () => {
  const fetcher = open('/chat/c1', url => {
    if (url.endsWith('/refresh')) return reply(token)
    if (url === '/health') return reply({ status: 'ok' })
    if (url === '/api/documents') return reply([doc])
    if (url.startsWith('/api/conversations/index?')) return reply({
      items: url.includes('view=recent') ? [{ id: 'c1', title: 'Observatory hours', updated_at: new Date().toISOString() }] : [],
      next_cursor: null,
    })
    if (url === '/api/conversations/c1/messages') return reply([
      { role: 'user', content: 'When does it open?', document_ids: [doc.id] },
      { role: 'assistant', content: 'The observatory opens at 9 a.m.', citations: [] },
    ])
    if (url === '/api/documents/search') return reply([
      { document_id: doc.id, document_name: doc.name, page: 2, excerpt: 'Found a matching passage.' },
    ])
    if (url.includes('/pages/')) return { ok: true, blob: async () => new Blob([]) }
  })
  expect(await screen.findByText('The observatory opens at 9 a.m.', {}, { timeout: 4000 })).toBeTruthy()
  expect(await screen.findByRole('button', { name: 'Observatory hours', exact: true })).toBeTruthy()
  fireEvent.click(screen.getByText(user.full_name))
  fireEvent.click(within(screen.getByRole('navigation', { name: 'Account shortcuts' })).getByRole('link', { name: 'Documents' }))
  expect(await screen.findByText(/ready/)).toBeTruthy()
  fireEvent.change(screen.getByLabelText('Search by meaning'), { target: { value: 'Opening hours' } })
  fireEvent.click(screen.getByRole('checkbox', { name: 'Search selected PDFs only' }))
  fireEvent.click(screen.getByRole('button', { name: 'Search', exact: true }))
  expect(await screen.findByText('Found a matching passage.')).toBeTruthy()
  const search = fetcher.mock.calls.find(([url]) => url === '/api/documents/search')
  expect(JSON.parse(search[1].body).document_ids).toEqual([doc.id])
})

test('a rejected access token refreshes once and returns to sign in if the cookie has expired', async () => {
  let refreshes = 0
  open('/dashboard', url => {
    if (url.endsWith('/refresh')) {
      refreshes++
      return refreshes < 3 ? reply({ ...token, access_token: `token-${refreshes}` }) : reply({ detail: 'Session expired' }, 401)
    }
    if (url.endsWith('/dashboard')) return refreshes === 1 ? reply({}, 401) : reply(stats)
    if (url.endsWith('/expired')) return reply({}, 401)
  })
  expect(await screen.findByText('Indexed chunks', {}, { timeout: 4000 })).toBeTruthy()
  expect(refreshes).toBe(2)
  await expect(request('/api/expired')).rejects.toThrow('Session expired')
  expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeTruthy()
})


test('changing conversations aborts an in-flight answer and ignores a late response', async () => {
  let resolveStream
  const late = new Promise(resolve => { resolveStream = resolve })
  const fetcher = open('/chat/c1', url => {
    if (url.endsWith('/refresh')) return reply(token)
    if (url === '/health') return reply({ status: 'ok' })
    if (url === '/api/documents') return reply([doc])
    if (url.startsWith('/api/conversations/index?')) return reply({ items: [], next_cursor: null })
    if (url === '/api/conversations/c1/messages') return reply([])
    if (url === '/api/conversations/c2/messages') return reply([
      { role: 'user', content: 'Second question', document_ids: [doc.id] },
      { role: 'assistant', content: 'Second answer', citations: [] },
    ])
    if (url === '/api/chat/stream') return late
  })
  await screen.findByRole('button', { name: 'Attach PDFs' })
  fireEvent.click(screen.getByRole('button', { name: 'Attach PDFs' }))
  await screen.findByRole('checkbox', { name: 'Include sample.pdf in questions' })
  fireEvent.change(screen.getByRole('textbox', { name: 'Ask about your PDFs' }), { target: { value: 'First question' } })
  fireEvent.click(screen.getByRole('button', { name: 'Send question' }))
  const [, options] = fetcher.mock.calls.find(([url]) => url === '/api/chat/stream')
  window.history.pushState({}, '', '/chat/c2')
  window.dispatchEvent(new PopStateEvent('popstate'))
  await screen.findByText('Second answer')
  expect(options.signal.aborted).toBe(true)
  resolveStream(new Response('event: final\ndata: {"answer":"Late first answer","citations":[],"conversation_id":"c1"}\n\n'))
  await new Promise(resolve => setTimeout(resolve, 0))
  expect(window.location.pathname).toBe('/chat/c2')
  expect(screen.queryByText('Late first answer')).toBeNull()
})

test('standard sign-in opens New Chat without requesting an answer', async () => {
  const fetcher = open('/login', url => {
    if (url.endsWith('/refresh')) return reply({ detail: 'Session expired' }, 401)
    if (url.endsWith('/login')) return reply(token)
    if (url === '/health') return reply({ status: 'ok' })
    if (url === '/api/documents') return reply([doc])
    if (url.startsWith('/api/conversations/index?')) return reply({ items: [], next_cursor: null })
  })
  const button = await screen.findByRole('button', { name: 'Sign in', exact: true })
  fireEvent.change(screen.getByLabelText('Email address'), { target: { value: user.email } })
  fireEvent.change(screen.getByLabelText('Password', { exact: true }), { target: { value: 'Password12345' } })
  fireEvent.click(button)
  expect(await screen.findByRole('heading', { name: 'What can I help with?' })).toBeTruthy()
  expect(window.location.pathname).toBe('/chat')
  expect(localStorage.getItem('askmydocs-theme')).toBe('system')
  expect(fetcher.mock.calls.some(([url]) => url.startsWith('/api/chat/'))).toBe(false)
})


test('keeps history and the reader closed until the user opens their secondary controls', async () => {
  open('/chat', url => {
    if (url.endsWith('/refresh')) return reply(token)
    if (url === '/health') return reply({ status: 'ok' })
    if (url === '/api/documents') return reply([doc, { ...doc, id: 'd2', name: 'other.pdf' }])
    if (url.startsWith('/api/conversations/index?')) return reply({
      items: url.includes('view=archived') ? [{ id: 'archived', title: 'Earlier notes', updated_at: doc.uploaded_at }] : [],
      next_cursor: null,
    })
    if (url.includes('/pages/')) return { ok: true, blob: async () => new Blob([]) }
  })
  const side = await screen.findByRole('complementary', { name: 'Chat sidebar' })
  expect(within(side).queryByRole('searchbox')).toBeNull()
  expect(side.querySelector('a[href="/documents"]')?.closest('.profile-menu')?.open).toBe(false)
  expect(screen.queryByRole('complementary', { name: 'Sources and PDF preview' })).toBeNull()
  const view = await screen.findByRole('button', { name: 'View PDF' })
  fireEvent.click(view)
  const picker = screen.getByRole('combobox', { name: 'PDF in reader' })
  fireEvent.change(picker, { target: { value: 'd2' } })
  expect(screen.getByRole('heading', { name: 'other.pdf' })).toBeTruthy()
  fireEvent.click(within(side).getByRole('button', { name: 'New chat' }))
  expect(screen.queryByRole('complementary', { name: 'Sources and PDF preview' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'View PDF' }))
  expect(screen.getByRole('heading', { name: 'sample.pdf' })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Close PDF viewer' }))
  fireEvent.click(screen.getByText(user.full_name))
  fireEvent.click(screen.getByRole('button', { name: 'Archived conversations' }))
  expect(await within(screen.getByRole('dialog', { name: 'Archived conversations' }))
    .findByRole('button', { name: 'Earlier notes' })).toBeTruthy()
})
