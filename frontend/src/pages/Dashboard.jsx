import { useEffect, useState } from 'react'
import { ArrowUpRight, FileText as FileIcon, Database, Files, MessageSquare, MessageSquarePlus, Upload } from 'lucide-react'
import { request } from '../services/api'
import { Link } from './Account'
import EvaluationResults from '../components/EvaluationResults'

export default function Dashboard({ navigate }) {
  const [dashboard, setDashboard] = useState(null)
  const [error, setError] = useState('')
  const [analytics, setAnalytics] = useState(null)
  const [reload, setReload] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    request('/api/dashboard', { signal: controller.signal })
      .then(setDashboard)
      .catch(failure => { if (!controller.signal.aborted) setError(failure.message) })
    request('/api/analytics', { signal: controller.signal }).then(setAnalytics).catch(() => {})
    return () => controller.abort()
  }, [reload])
  return <main className="dashboard-page">
    <div className="dashboard-heading">
      <div><h1>Dashboard</h1><p className="muted">Your PDFs, conversations and indexing activity.</p></div>
      <div className="actions">
        <Link to="/documents" navigate={navigate} className="button secondary"><Upload size={17} /> Upload PDFs</Link>
        <Link to="/chat" navigate={navigate} className="button primary"><MessageSquarePlus size={17} /> Start new chat</Link>
      </div>

    </div>

    {error && <div className="dashboard-error">
      <p className="inline-error" role="alert">{error}</p>
      <button type="button" className="button secondary" onClick={() => { setError(''); setReload(value => value + 1) }}>Retry dashboard</button>
    </div>}
    {!dashboard && !error && <div className="loading" role="status">Loading dashboard…<div /><div /></div>}
    {dashboard && <>
      <div className="dashboard-stats">
        {[
          [Files, 'Uploaded documents', dashboard.document_count],
          [MessageSquare, 'Conversations', dashboard.conversation_count],
          [MessageSquarePlus, 'Questions asked', dashboard.question_count],
          [Database, 'Indexed chunks', dashboard.chunk_count],
        ].map(([Icon, label, count]) => <article key={label} className="panel stat"><Icon size={19} /><strong>{count}</strong><span>{label}</span></article>)}
      </div>
      <div className="dashboard-recent">
        <section className="panel">
          <h2>Recent documents</h2>
          {dashboard.recent_documents.length ? <ul>{dashboard.recent_documents.map(doc =>
            <li key={doc.id}><Link to={`/documents/${doc.id}`} navigate={navigate}><FileIcon />{doc.name}<ArrowUpRight size={13} /></Link><small>{doc.page_count} pages</small></li>,
          )}</ul> : <p className="muted">Your uploaded PDFs will appear here.</p>}
        </section>
        <section className="panel">
          <h2>Recent conversations</h2>
          {dashboard.recent_conversations.length ? <ul>{dashboard.recent_conversations.map(chat =>
            <li key={chat.id}><Link to={`/chat/${chat.id}`} navigate={navigate}><MessageSquare size={15} />{chat.title}<ArrowUpRight size={13} /></Link><small>{new Date(chat.updated_at).toLocaleDateString()}</small></li>,
          )}</ul> : <p className="muted">Start a chat to save a conversation.</p>}
        </section>
      </div>
    </>}
    <div className="insights">
      {analytics && <section className="panel stat">
        <h2>AI activity</h2>
        <p>Average response: {analytics.average_response_ms == null ? 'Not measured' : `${Math.round(analytics.average_response_ms)} ms`}</p>
        <p>Average retrieval: {analytics.average_retrieval_ms == null ? 'Not measured' : `${Math.round(analytics.average_retrieval_ms)} ms`}</p>
        <p>Average generation: {analytics.average_generation_ms == null ? 'Not measured' : `${Math.round(analytics.average_generation_ms)} ms`}</p>
        <p>Verified citations: {analytics.verified_citations}</p>
        <p>Processing errors: {analytics.processing_errors}</p>
        <p>Tool usage: {Object.entries(analytics.tool_usage).map(([tool, count]) => `${tool} (${count})`).join(', ') || 'No recorded use'}</p>
      </section>}
      <EvaluationResults />
    </div>
  </main>
}
