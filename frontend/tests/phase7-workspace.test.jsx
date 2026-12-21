import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import AnswerMarkdown from '../src/components/AnswerMarkdown'
import ChatPanel from '../src/components/ChatPanel'
import ConversationList, { activityGroup } from '../src/components/ConversationList'
import { request } from '../src/services/api'

vi.mock('../src/services/api', () => ({ request: vi.fn() }))

afterEach(() => {
  cleanup()
  vi.resetAllMocks()
})

const recent = { id: 'r', title: 'Reading plan', updated_at: new Date().toISOString() }
const pinned = { id: 'p', title: 'Pinned handbook', pinned: true, updated_at: recent.updated_at }
const archived = { id: 'a', title: 'Past notes', archived_at: recent.updated_at, updated_at: recent.updated_at }
function page(items, next_cursor = null) { return { items, next_cursor } }
function readParams(url) { return new URL(url, 'http://localhost').searchParams }

test('groups history by calendar date in the local timezone', () => {
  const today = new Date(2026, 3, 11, 10)
  expect(activityGroup(new Date(2026, 3, 11, 1), today)).toBe('Today')
  expect(activityGroup(new Date(2026, 3, 10, 1), today)).toBe('Yesterday')
  expect(activityGroup(new Date(2026, 3, 6, 1), today)).toBe('Previous 7 days')
  expect(activityGroup(new Date(2026, 2, 28, 1), today)).toBe('Older')
})

test('paginates recents and switches between history search and archive', async () => {
  request.mockImplementation(url => {
    const p = readParams(url)
    if (p.get('view') === 'pinned') return Promise.resolve(page([pinned]))
    if (p.get('view') === 'archived') return Promise.resolve(page([archived]))
    if (p.get('q')) return Promise.resolve(page([recent]))
    if (p.get('cursor')) return Promise.resolve(page([recent, { ...recent, id: 'b', title: 'Another chat' }]))
    return Promise.resolve(page([recent], 'next'))
  })
  const open = vi.fn()
  const create = vi.fn()
  render(<ConversationList open={open} create={create} />)
  expect(await screen.findByRole('button', { name: pinned.title })).toBeTruthy()
  expect(within(screen.getByRole('region', { name: 'Today' })).getByText(recent.title)).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Load more chats' }))
  expect(await screen.findByRole('button', { name: 'Another chat' })).toBeTruthy()
  expect(screen.getAllByRole('button', { name: recent.title })).toHaveLength(1)
  fireEvent.change(screen.getByRole('searchbox', { name: 'Search chats' }), { target: { value: 'calibration' } })
  await screen.findByText('Search results')
  expect(request.mock.calls.some(([url]) => readParams(url).get('q') === 'calibration')).toBe(true)
  fireEvent.click(screen.getByRole('button', { name: 'Archived chats' }))
  fireEvent.click(await screen.findByRole('button', { name: archived.title }))
  expect(open).toHaveBeenCalledWith(archived.id)
  fireEvent.click(screen.getByRole('button', { name: 'New chat' }))
  expect(create).toHaveBeenCalledOnce()
})

test('dispatches pin, archive, rename and restore actions', async () => {
  request.mockImplementation(url => Promise.resolve(page(readParams(url).get('view') === 'archived'
    ? [archived] : readParams(url).get('view') === 'recent' ? [recent] : [])))
  const change = vi.fn(async () => true)
  const remove = vi.fn()
  render(<ConversationList change={change} remove={remove} />)
  await screen.findByRole('button', { name: recent.title })
  const actions = () => fireEvent.click(screen.getByLabelText('Actions for ' + recent.title))
  actions()
  fireEvent.click(screen.getByRole('button', { name: 'Pin', hidden: true }))
  expect(change).toHaveBeenCalledWith(recent.id, { pinned: true })
  actions()
  fireEvent.click(screen.getByRole('button', { name: 'Archive', exact: true, hidden: true }))
  expect(change).toHaveBeenCalledWith(recent.id, { archived: true })
  actions()
  fireEvent.click(screen.getByRole('button', { name: 'Rename', hidden: true }))
  fireEvent.change(screen.getByRole('textbox', { name: 'Conversation title' }), { target: { value: ' A better title ' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))
  await waitFor(() => expect(change).toHaveBeenCalledWith(recent.id, { title: 'A better title' }))
  await screen.findByRole('button', { name: recent.title })
  actions()
  fireEvent.click(screen.getByRole('button', { name: 'Delete', hidden: true }))
  expect(remove).toHaveBeenCalledWith(recent.id)
  fireEvent.click(screen.getByRole('button', { name: 'Archived chats' }))
  await screen.findByRole('button', { name: archived.title })
  fireEvent.click(screen.getByLabelText('Actions for ' + archived.title))
  fireEvent.click(screen.getByRole('button', { name: 'Restore', hidden: true }))
  expect(change).toHaveBeenCalledWith(archived.id, { archived: false })
})

describe('chat rendering', () => {
  test('renders inert Markdown, syntax tokens, a scrollable table, and exact code copying', () => {
    const copy = vi.fn()
    const text = ['```python', 'def count():', '    return 73', '```', '', '| Value |', '| --- |', '| 73 |', '',
      '[example](https://example.test) ![photo](https://example.test/image.png)', '', '<span>Untrusted HTML</span>'].join('\n')
    const { container } = render(<AnswerMarkdown answer={text} copy={copy} />)
    expect(container.querySelector('.code-keyword').textContent).toBe('def')
    expect(container.querySelector('.code-number').textContent).toBe('73')
    expect(within(screen.getByRole('region', { name: 'Answer table' })).getByRole('table')).toBeTruthy()
    expect(container.querySelector('img, a, script')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Copy code' }))
    expect(copy).toHaveBeenCalledWith('def count():\n    return 73', 'Code copied.')
  })
  test('retains the draft while offline and passes Stop through to the streaming controller', () => {
    const cancel = vi.fn()
    const ask = vi.fn()
    const props = { turns: [], question: 'A draft', selectedCount: 1, ask }
    const { rerender } = render(<ChatPanel {...props} offline />)
    expect(screen.getByRole('textbox').value).toBe('A draft')
    expect(screen.getByRole('button', { name: 'Send question' }).disabled).toBe(true)
    expect(screen.getByRole('status').textContent).toContain('offline')
    rerender(<ChatPanel {...props} busy cancel={cancel} pendingAnswer="Verified partial text" />)
    expect(screen.getByText('Verified partial text')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }))
    expect(cancel).toHaveBeenCalledOnce()
    expect(ask).not.toHaveBeenCalled()
  })
})
