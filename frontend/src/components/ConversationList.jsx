import { Archive, ChevronLeft, Ellipsis, MessageSquare, Pencil, Pin, PinOff, Plus, RotateCcw, Search, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { request } from '../services/api'

export function activityGroup(value, today = new Date()) {
  const date = new Date(value)
  const midnight = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  if (date >= midnight) return 'Today'
  midnight.setDate(midnight.getDate() - 1)
  if (date >= midnight) return 'Yesterday'
  midnight.setDate(midnight.getDate() - 6)
  return date >= midnight ? 'Previous 7 days' : 'Older'
}

function indexUrl(view, query, cursor) {
  const params = new URLSearchParams({ view, limit: '20' })
  if (query) params.set('q', query)
  if (cursor) params.set('cursor', cursor)
  return '/api/conversations/index?' + params
}

export default function ConversationList({ selected, disabled, open, create, change, remove, revision, searchRef, archiveOnly = false, showNavigation = true }) {
  const [query, setQuery] = useState('')
  const [archive, setArchive] = useState(false)
  const [pages, setPages] = useState({})
  const [loading, setLoading] = useState(true)
  const [more, setMore] = useState('')
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const [editing, setEditing] = useState(null)
  const [title, setTitle] = useState('')
  const scope = useRef(null)
  const keyword = query.trim()
  const showingArchive = archiveOnly || archive
  const view = showingArchive ? 'archived' : keyword ? 'active' : 'recent'

  useEffect(() => {
    const controller = new AbortController()
    scope.current = controller
    setLoading(true)
    setMore('')
    setError('')
    setPages({})
    const filters = view === 'recent' ? ['pinned', 'recent'] : [view]
    const timer = setTimeout(async () => {
      try {
        const results = await Promise.all(filters.map(filter =>
          request(indexUrl(filter, keyword), { signal: controller.signal })))
        if (!controller.signal.aborted) setPages(Object.fromEntries(filters.map((filter, i) => [filter, results[i]])))
      } catch (failure) {
        if (!controller.signal.aborted) setError(failure.message)
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }, keyword ? 260 : 0)
    return () => { clearTimeout(timer); controller.abort() }
  }, [view, keyword, revision, retry])

  async function loadMore(filter) {
    if (more || !pages[filter]?.next_cursor) return
    const controller = scope.current
    setMore(filter)
    setError('')
    try {
      const next = await request(indexUrl(filter, keyword, pages[filter].next_cursor), { signal: controller.signal })
      if (!controller.signal.aborted) setPages(previous => {
        const seen = new Set(previous[filter].items.map(item => item.id))
        return { ...previous, [filter]: { ...next,
          items: [...previous[filter].items, ...next.items.filter(item => !seen.has(item.id))] } }
      })
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure.message)
    } finally {
      if (!controller.signal.aborted) setMore('')
    }
  }

  function renderChat(item) {
    const active = selected === item.id
    return <li key={item.id} className={active ? 'selected' : ''}>
      {editing === item.id ? <form className="chat-rename" onSubmit={async event => {
        event.preventDefault()
        if (title.trim() && await change(item.id, { title: title.trim() })) setEditing(null)
      }}>
        <input autoFocus aria-label="Conversation title" value={title} onChange={event => setTitle(event.target.value)}
          required maxLength={120} onKeyDown={event => { if (event.key === 'Escape') setEditing(null) }} />
        <button className="button secondary" type="submit" disabled={!title.trim() || disabled}>Save</button>
        <button className="button text-button" type="button" onClick={() => setEditing(null)}>Cancel</button>
      </form> : <>
        <button type="button" className="conversation-title" aria-current={active ? 'page' : undefined} title={item.title}
          disabled={disabled} onClick={() => open(item.id)}><MessageSquare size={14} aria-hidden="true" /><span>{item.title}</span></button>
        <details className="conversation-menu" onKeyDown={event => {
          if (event.key === 'Escape' && event.currentTarget.open) {
            event.stopPropagation()
            event.currentTarget.open = false
            event.currentTarget.querySelector('summary')?.focus()
          }
        }}>
          <summary aria-label={'Actions for ' + item.title} title="Conversation actions"><Ellipsis size={17} /></summary>
          <div className="conversation-menu-items">
            <button type="button" disabled={disabled} onClick={() => { setTitle(item.title); setEditing(item.id) }}><Pencil size={14} /> Rename</button>
            {!item.archived_at && <button type="button" disabled={disabled} onClick={event => {
              event.currentTarget.closest('details').open = false
              change(item.id, { pinned: !item.pinned })
            }}>{item.pinned ? <PinOff size={14} /> : <Pin size={14} />}{item.pinned ? 'Unpin' : 'Pin'}</button>}
            <button type="button" disabled={disabled} onClick={event => {
              event.currentTarget.closest('details').open = false
              change(item.id, { archived: !item.archived_at })
            }}>{item.archived_at ? <RotateCcw size={14} /> : <Archive size={14} />}{item.archived_at ? 'Restore' : 'Archive'}</button>
            <button type="button" disabled={disabled} className="delete" onClick={event => {
              event.currentTarget.closest('details').open = false
              remove(item.id)
            }}><Trash2 size={14} /> Delete</button>
          </div>
        </details>
      </>}
    </li>
  }

  const items = pages[view]?.items ?? []
  const groups = {}
  if (view === 'recent' && !loading) for (const item of items) {
    const group = activityGroup(item.updated_at)
    const rows = groups[group] ?? (groups[group] = [])
    rows.push(item)
  }
  const pageButton = filter => pages[filter]?.next_cursor && <button type="button" className="button text-button history-more"
    disabled={Boolean(more)} onClick={() => loadMore(filter)}>{more === filter ? 'Loading…' : filter === 'pinned' ? 'More pinned chats' : 'Load more chats'}</button>

  return <section className="panel conversation-list phase7-history" aria-label="Conversation history">
    <div className="panel-title"><MessageSquare size={17} aria-hidden="true" /><h2>{showingArchive ? 'Archived chats' : 'Your chats'}</h2></div>
    {!archiveOnly && <button type="button" className="button primary new-chat" disabled={disabled} onClick={create}><Plus size={18} /> New chat</button>}
    {showNavigation && <>
    <label className="history-search"><Search size={16} aria-hidden="true" />
      <input ref={searchRef} type="search" aria-label={archive ? 'Search archived chats' : 'Search chats'}
        placeholder={archive ? 'Search the archive…' : 'Search chats…'} maxLength={120} value={query} onChange={event => setQuery(event.target.value)} />
      {!archive && <kbd aria-hidden="true">Ctrl K</kbd>}
    </label>
    <button type="button" className="button text-button archive-link" onClick={() => { setQuery(''); setArchive(!archive) }}>
      {archive ? <ChevronLeft size={16} /> : <Archive size={16} />}{archive ? 'Back to chats' : 'Archived chats'}
    </button></>}
    {loading && <p className="history-state muted" role="status">Loading chats…</p>}
    {error && <div className="history-state"><p className="inline-error" role="alert">{error}</p>
      <button type="button" className="button secondary" onClick={() => setRetry(value => value + 1)}>Retry chats</button></div>}
    {!loading && !error && !items.length && !pages.pinned?.items.length && <p className="history-state muted">
      {keyword ? 'No chats match your search.' : showingArchive ? 'Your archive is empty.' : 'Your saved chats will appear here.'}
    </p>}
    {!!pages.pinned?.items.length && <><h3><Pin size={13} /> Pinned</h3>
      <ul>{pages.pinned.items.map(renderChat)}</ul>{pageButton('pinned')}</>}
    {view === 'recent' ? Object.entries(groups).map(([group, rows]) => <section key={group} aria-label={group}>
      <h3>{group}</h3><ul>{rows.map(renderChat)}</ul></section>)
      : !!items.length && <><h3>{keyword ? 'Search results' : 'Archived'}</h3><ul>{items.map(renderChat)}</ul></>}
    {pageButton(view)}
  </section>
}
