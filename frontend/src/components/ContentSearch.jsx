import { Search } from 'lucide-react'
import { useState } from 'react'
import { request } from '../services/api'
import CitationList from './CitationList'

export default function ContentSearch({ selected, showSources, openPage, documents, preview }) {
  const [query, setQuery] = useState('')
  const [withinSelection, setWithinSelection] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState(null)
  const [results, setResults] = useState([])
  async function search(event) {
    event.preventDefault()
    if (!query.trim() || busy) return
    setBusy(true)
    setMessage(null)
    try {
      const results = await request('/api/documents/search', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: query.trim(), document_ids: withinSelection ? selected : null }),
      })
      setResults(results)
      showSources(results)
      setMessage({ text: results.length ? `${results.length} matching excerpts` : 'No matching passages found.' })
    } catch (error) {
      setMessage({ text: error.message, error: true })
    } finally {
      setBusy(false)
    }
  }

  return <section className="panel content-search">
    <div className="panel-title"><Search size={18} /><h2>Search documents</h2></div>
    <form onSubmit={search}>
      <label className="field">Search by meaning<textarea value={query} maxLength={2000} rows={3}
        onChange={event => setQuery(event.target.value)} placeholder="What do you want to find?" required /></label>
      <label className="scope"><input type="checkbox" checked={withinSelection}
        onChange={event => setWithinSelection(event.target.checked)} /> Search selected PDFs only</label>
      <button className="button primary" disabled={busy || !query.trim() || (withinSelection && !selected.length)}>{busy ? 'Searching…' : 'Search'}</button>
    </form>
    {message && <p className={message.error ? 'inline-error search-summary' : 'search-summary'} role={message.error ? 'alert' : 'status'}>{message.text}</p>}
    {!message?.error && <CitationList citations={results} documents={documents} openPage={source => openPage(source, results)} preview={preview} />}
  </section>
}
