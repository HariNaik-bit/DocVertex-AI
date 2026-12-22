import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import DocumentSidebar from '../src/components/DocumentSidebar'
import ChatPanel from '../src/components/ChatPanel'

afterEach(cleanup)

test('the restricted library requires a declaration for each batch', () => {
  const upload = vi.fn()
  render(<DocumentSidebar documents={[]} selected={[]} upload={upload} requireDeclaration />)
  const dropzone = screen.getByRole('button', { name: /add pdfs/i }).parentElement
  const files = [new File(['one'], 'one.pdf'), new File(['two'], 'two.pdf')]
  fireEvent.drop(dropzone, { dataTransfer: { files } })
  expect(upload).not.toHaveBeenCalled()
  expect(screen.getByRole('alert').textContent).toMatch(/confirm document eligibility/i)
  const declaration = screen.getByRole('checkbox', { name: /permission to use every PDF/i })
  fireEvent.click(declaration)
  fireEvent.drop(dropzone, { dataTransfer: { files } })
  expect(upload).toHaveBeenCalledExactlyOnceWith(files, true)
  expect(declaration.checked).toBe(false)
})

test('chat can submit with Gemini off and exposes a distinct opt-in', () => {
  const ask = vi.fn()
  const setGeminiConsent = vi.fn()
  render(<ChatPanel turns={[]} question="Find a sensor" selectedCount={1}
    geminiConsent={false} setGeminiConsent={setGeminiConsent} ask={ask} />)
  const consent = screen.getByRole('checkbox', { name: /use gemini for this request/i })
  expect(consent.checked).toBe(false)
  fireEvent.submit(screen.getByRole('button', { name: /send question/i }).closest('form'))
  expect(ask).toHaveBeenCalledOnce()
  fireEvent.click(consent)
  expect(setGeminiConsent).toHaveBeenCalledExactlyOnceWith(true)
})
test('extractive summary opens exact inline citations and groups all excerpts by page', () => {
  const openPage = vi.fn()
  const second = { document_id: 'field', document_name: 'Field.pdf', page: 2, excerpt: 'The sensor monitors drift.' }
  const samePage = { ...second, excerpt: 'A second distinct supporting excerpt.' }
  const first = { ...second, page: 1, excerpt: 'The observatory operates a telescope.' }
  const turn = {
    question: 'Summarize PDF',
    answer_origin: 'extractive',
    tool: 'summary',
    support: 'supported',
    answer: '### Key concepts\n\n- The sensor monitors drift. [source:1]\n\nThe observatory operates a telescope. [source:2]',
    inline_sources: [second, first],
    citations: [first, second, { ...second, excerpt: 'The sensor monitors  drift.' }, samePage],
  }
  render(<ChatPanel turns={[turn]} documents={[{ id: 'field' }]} selectedCount={1}
    question="" openPage={openPage} />)
  expect(screen.getByText('Extractive summary · Private')).toBeTruthy()
  expect(screen.getByRole('heading', { name: 'Key concepts' })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Open Field.pdf, Page 2' }))
  expect(openPage).toHaveBeenCalledExactlyOnceWith(second, turn.citations)
  const evidence = screen.getByText('Supporting evidence · 2 pages').parentElement
  expect(evidence.querySelectorAll('.summary-evidence-page')).toHaveLength(2)
  const pageTwo = screen.getByText('Field.pdf · Page 2').parentElement
  expect(pageTwo.querySelectorAll('blockquote')).toHaveLength(2)
})
