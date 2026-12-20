import { useState } from 'react'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import EvidencePanel from '../src/components/EvidencePanel'
import ContentSearch from '../src/components/ContentSearch'
import ChatPanel from '../src/components/ChatPanel'

const document = { id: 'synthetic-doc', name: 'Field guide.pdf', page_count: 9 }
const source = { document_id: document.id, document_name: document.name, page: 4,
  excerpt: 'Section: Wireless networks\nA mesh network routes traffic between nearby nodes.' }

afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

test('search displays the exact passage and opens its document and page', async () => {
  const openPage = vi.fn()
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json([source])))
  render(<ContentSearch selected={[document.id]} documents={[document]} showSources={vi.fn()} openPage={openPage} />)
  fireEvent.change(screen.getByLabelText('Search by meaning'), { target: { value: 'How does mesh routing work?' } })
  fireEvent.click(screen.getByRole('button', { name: 'Search' }))
  expect(await screen.findByText('Wireless networks')).toBeTruthy()
  expect(screen.getByText('A mesh network routes traffic between nearby nodes.')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Open page 4' }))
  expect(openPage).toHaveBeenCalledWith(source, [source])
})

test('protected evidence stays on the same page in expanded mode, without eager thumbnails or image reloads', async () => {
  const fetcher = vi.fn(async () => new Response(new Blob(['sample'], { type: 'image/png' })))
  vi.stubGlobal('fetch', fetcher)
  vi.stubGlobal('URL', class extends URL {
    static createObjectURL() { return 'blob:page-fixture' }
    static revokeObjectURL() {}
  })
  function Reader() {
    const [page, setPage] = useState(source)
    const [expanded, setExpanded] = useState(false)
    return <EvidencePanel captions={[]} citations={[source]} preview={page} selectPreview={setPage} documents={[document]}
      protectedPreview expanded={expanded} setExpanded={setExpanded} openPage={setPage} />
  }
  render(<Reader />)
  expect(await screen.findByRole('img', { name: 'Field guide.pdf, page 4' })).toBeTruthy()
  expect(fetcher).toHaveBeenCalledTimes(1)
  expect(fetcher.mock.calls[0][0]).toBe('/api/documents/synthetic-doc/pages/4/evidence')
  expect(JSON.parse(fetcher.mock.calls[0][1].body).excerpt).toBe('A mesh network routes traffic between nearby nodes.')
  fireEvent.click(screen.getByRole('button', { name: 'Expand reader' }))
  expect(await screen.findByRole('dialog', { name: 'Expanded PDF reader' })).toBeTruthy()
  expect(fetcher).toHaveBeenCalledTimes(1)
  fireEvent.click(screen.getByRole('button', { name: 'All pages' }))
  fireEvent.click(screen.getByRole('button', { name: 'Page thumbnails' }))
  await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(3))
  expect(fetcher.mock.calls.slice(1).map(([url]) => url).sort()).toEqual([
    '/api/documents/synthetic-doc/pages/3', '/api/documents/synthetic-doc/pages/5',
  ])
  const number = screen.getByRole('textbox', { name: 'Page number' })
  fireEvent.change(number, { target: { value: '7' } })
  fireEvent.blur(number)
  expect(await screen.findByRole('img', { name: 'Field guide.pdf, page 7' })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }))
  expect(screen.getByLabelText('Zoom percentage').textContent).toBe('125%')
  fireEvent.click(screen.getByRole('button', { name: 'Close expanded viewer' }))
  expect(await screen.findByRole('img', { name: 'Field guide.pdf, page 7' })).toBeTruthy()
  fireEvent.keyDown(screen.getByLabelText('Scrollable PDF page'), { key: 'ArrowLeft' })
  expect(await screen.findByRole('img', { name: 'Field guide.pdf, page 6' })).toBeTruthy()
})
test('arrows follow deduplicated results for just the selected PDF, while all pages stays sequential', () => {
  const pageTwo = { ...source, page: 2, excerpt: 'The second page has a result.' }
  const pageSeven = { ...source, page: 7, excerpt: 'The seventh page has a result.' }
  const duplicate = { ...source, excerpt: 'Another passage on page four.' }
  const other = { ...source, page: 3, document_id: 'other', document_name: 'Other PDF' }
  const docs = [document, { id: 'other', name: 'Other PDF', page_count: 6 }]
  function Reader() {
    const [page, setPage] = useState(duplicate)
    const [hits, setHits] = useState([pageSeven, source, other, duplicate, pageTwo])
    return <>
      <button onClick={() => setPage(other)}>Other document</button>
      <button onClick={() => setHits([])}>Clear results</button>
      <EvidencePanel citations={hits} preview={page} selectPreview={setPage} documents={docs} openPage={setPage} />
    </>
  }
  render(<Reader />)
  expect(screen.getByRole('button', { name: 'Matched pages' }).getAttribute('aria-pressed')).toBe('true')
  expect(screen.getByText('Match 2 of 3')).toBeTruthy()
  expect(screen.getAllByRole('button', { name: 'Open matched page 4' })).toHaveLength(1)
  expect(screen.queryByRole('button', { name: 'Open matched page 3' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Next page' }))
  expect(screen.getByRole('img', { name: 'Field guide.pdf, page 7' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Next page' }).disabled).toBe(true)
  fireEvent.click(screen.getByRole('button', { name: 'Open matched page 2' }))
  expect(screen.getByText('Match 1 of 3')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'All pages' }))
  fireEvent.click(screen.getByRole('button', { name: 'Next page' }))
  expect(screen.getByRole('img', { name: 'Field guide.pdf, page 3' })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Other document' }))
  expect(screen.getByText('Match 1 of 1')).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Open matched page 7' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Clear results' }))
  expect(screen.queryByText('Match 1 of 1')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Next page' }))
  expect(screen.getByRole('img', { name: 'Other PDF, page 4' })).toBeTruthy()
})

test('a citation from an older chat answer opens that answer’s matches', () => {
  const older = [source, { ...source, page: 8, excerpt: 'A later matching page.' }]
  const newer = [{ ...source, page: 3, excerpt: 'The newest answer has a different source.' }]
  const openPage = vi.fn()
  render(<ChatPanel documents={[document]} openPage={openPage} question="" selectedCount={1}
    turns={[{ question: 'Older question', answer: 'Older answer', citations: older },
      { question: 'Newer question', answer: 'Newer answer', citations: newer }]} />)
  fireEvent.click(screen.getByText('2 sources'))
  fireEvent.click(screen.getByRole('button', { name: 'Open page 8' }))
  expect(openPage).toHaveBeenCalledExactlyOnceWith(older[1], older)
})

test('retries a failed protected PDF page with the same excerpt', async () => {
  const fetcher = vi.fn()
    .mockResolvedValueOnce(Response.json({ detail: 'Preview unavailable' }, { status: 503 }))
    .mockResolvedValueOnce(new Response(new Blob(['sample'], { type: 'image/png' })))
  vi.stubGlobal('fetch', fetcher)
  vi.stubGlobal('URL', class extends URL {
    static createObjectURL() { return 'blob:retry-fixture' }
    static revokeObjectURL() {}
  })
  render(<EvidencePanel citations={[source]} preview={source} selectPreview={vi.fn()} documents={[document]}
    protectedPreview openPage={vi.fn()} />)
  expect(await screen.findByRole('alert')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Retry page' }))
  expect(await screen.findByRole('img', { name: 'Field guide.pdf, page 4' })).toBeTruthy()
  expect(fetcher).toHaveBeenCalledTimes(2)
  expect(fetcher.mock.calls[1][0]).toBe('/api/documents/synthetic-doc/pages/4/evidence')
  expect(JSON.parse(fetcher.mock.calls[1][1].body).excerpt).toBe('A mesh network routes traffic between nearby nodes.')
})
