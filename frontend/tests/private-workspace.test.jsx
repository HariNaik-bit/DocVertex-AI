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