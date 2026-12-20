
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import App from '../src/App'
import Workspace from '../src/pages/Workspace'

function requestFixture(callback) {
  const fetcher = vi.fn(async (url, options = {}) => {
    const result = callback(url, options)
    return result === undefined ? { ok: false, status: 401, json: async () => ({ detail: 'Signed out' }) }
      : { ok: true, status: result === null ? 204 : 200, json: async () => result }
  })
  vi.stubGlobal('fetch', fetcher)
  return fetcher
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  localStorage.clear()
  window.history.replaceState({}, '', '/')
})

test('the landing demo switches workflows and toggles the source highlight', () => {
  requestFixture(() => undefined)
  render(<App />)
  const demo = within(screen.getByRole('region', { name: 'Interactive product demo' }))
  fireEvent.click(demo.getByRole('button', { name: 'OCR', exact: true }))
  expect(demo.getByText('Text extracted from a scan')).toBeTruthy()
  const citation = demo.getByRole('button', { name: /Scanned field log/ })
  expect(citation.getAttribute('aria-pressed')).toBe('true')
  fireEvent.click(citation)
  expect(citation.getAttribute('aria-pressed')).toBe('false')
  fireEvent.click(demo.getByRole('button', { name: 'Search', exact: true }))
  expect(demo.getByText('One matching passage')).toBeTruthy()
})

test('a missing route has a working way home and sets the page title', async () => {
  requestFixture(() => undefined)
  window.history.replaceState({}, '', '/missing-screen')
  render(<App />)
  expect(await screen.findByRole('heading', { name: 'This page could not be found.' })).toBeTruthy()
  expect(document.title).toBe('Page unavailable · DocVertex AI')
  fireEvent.click(screen.getByRole('link', { name: 'Back to home' }))
  expect(screen.getByRole('heading', { name: /Where documents meet intelligence\./ })).toBeTruthy()
  expect(window.location.pathname).toBe('/')
})

test('canceling PDF removal leaves the library unchanged and confirming sends one delete', async () => {
  const fetcher = requestFixture((url, options) => {
    if (url === '/health') return { status: 'ok' }
    if (url === '/api/documents') return [{ id: 'sample', name: 'Field notes.pdf', size: 1056, page_count: 3 }]
    if (url === '/api/documents/sample' && options.method === 'DELETE') return null
  })
  render(<Workspace />)
  const remove = await screen.findByRole('button', { name: 'Remove Field notes.pdf' })
  fireEvent.click(remove)
  const dialog = screen.getByRole('dialog')
  expect(document.activeElement).toBe(within(dialog).getByRole('button', { name: 'Cancel' }))
  fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(fetcher.mock.calls.filter(([, options]) => options?.method === 'DELETE')).toHaveLength(0)
  fireEvent.click(remove)
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Remove PDF' }))
  expect(await screen.findByText('PDF removed.')).toBeTruthy()
  expect(fetcher.mock.calls.filter(([, options]) => options?.method === 'DELETE')).toHaveLength(1)
})
