import { ArrowDown, ArrowUp, Copy, FileSearch, Plus, RotateCw, Sparkles, Square, Trash2, WifiOff } from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'
import { PRODUCT_NAME } from '../brand'
import AnswerMarkdown from './AnswerMarkdown'
import CitationList from './CitationList'

function groupCitations(citations) {
  const pages = new Map()
  for (const source of citations) {
    const key = JSON.stringify([source.document_id, source.document_name, source.page])
    if (!pages.has(key)) pages.set(key, new Map())
    const normalized = source.excerpt.trim().replace(/\s+/g, ' ')
    if (!pages.get(key).has(normalized)) pages.get(key).set(normalized, source)
  }
  return [...pages.values()].map(excerpts => [...excerpts.values()])
}

function SummaryEvidence({ pages, openPage, documents, preview }) {
  return <details className="chat-citations">
    <summary>Supporting evidence · {pages.length} {pages.length === 1 ? 'page' : 'pages'}</summary>
    {pages.map(sources => {
      const source = sources[0]
      return <details className="summary-evidence-page" key={JSON.stringify([source.document_id, source.document_name, source.page])}>
        <summary>{source.document_name} · Page {source.page}</summary>
        <CitationList citations={sources} documents={documents} openPage={openPage} preview={preview} compact />
      </details>
    })}
  </details>
}
import { stageLabels } from './DocumentSidebar'

export default function ChatPanel({ turns, question, setQuestion, ask, regenerate, clear, busy, selectedCount, showSources, notify,
  progress, cancel, exportConversation, searchKeyword, geminiConsent, setGeminiConsent, documents, openPage, preview,
  selectedDocuments = [], attach, unselect, uploadState, offline = false, loadingHistory = false, pendingAnswer = '', compact = false }) {
  const textarea = useRef(null)
  const feed = useRef(null)
  const following = useRef(true)
  const geminiDisclosure = useRef(null)
  const [showLatest, setShowLatest] = useState(false)
  const canSend = !busy && !offline && Boolean(question.trim()) && selectedCount > 0

  useLayoutEffect(() => {
    if (!textarea.current) return
    const input = textarea.current
    input.style.height = 'auto'
    input.style.height = Math.max(38, Math.min(input.scrollHeight, 144)) + 'px'
  }, [question])

  function goToLatest() {
    if (feed.current) feed.current.scrollTop = feed.current.scrollHeight
    following.current = true
    setShowLatest(false)
  }

  useLayoutEffect(() => {
    if (!turns.length || following.current) goToLatest()
  }, [turns, busy, progress, pendingAnswer])

  function trackScroll() {
    const box = feed.current
    following.current = box.scrollHeight - box.scrollTop - box.clientHeight < 70
    setShowLatest(!following.current)
  }

  const empty = turns.length === 0 && !busy

  const consent = geminiConsent !== undefined && <label className="workspace-declaration gemini-declaration">
    <input type="checkbox" checked={geminiConsent} disabled={busy} onChange={event => setGeminiConsent(event.target.checked)} />
    <span>Use Gemini for this request. I confirm this is eligible developer use and I have the rights to share these questions, recent questions and excerpts with Google. They contain no personal, sensitive or confidential information. Google may use them to improve its products, and humans may review them.</span>
  </label>

  const send = compact && cancel
    ? <button type="button" className="button primary send" aria-label="Stop generation" title="Stop generation" onClick={cancel}><Square size={16} /></button>
    : <button type="submit" className="button primary send" aria-label="Send question" title="Send question" disabled={!canSend}><ArrowUp size={21} /></button>

  async function copyAnswer(value, message = 'Answer copied.') {
    try {
      await navigator.clipboard.writeText(value)
      notify(message)
    } catch {
      notify('Clipboard unavailable. You can select and copy the answer.', true)
    }
  }

  return (
    <section className="panel chat" aria-label="Document chat" data-empty={compact && empty}>
      {(!compact || exportConversation || !empty) && <div className="panel-title chat-toolbar">
        {!compact && <><Sparkles size={18} /><h2>Conversation</h2></>}
        {exportConversation && <details className="export-menu"><summary>Export</summary><select aria-label="Export conversation" value="" onChange={event => exportConversation(event.target.value)}>
          <option value="" disabled>Format</option><option value="md">Markdown</option>
          <option value="txt">Text</option><option value="pdf">PDF</option>
        </select></details>}
        {(!compact || !empty) && <button className="icon-button clear-chat" type="button" aria-label="Clear chat" title="Clear chat" disabled={busy || turns.length === 0} onClick={clear}><Trash2 size={17} /></button>}
      </div>}
      <div className="chat-body" ref={feed} onScroll={trackScroll} aria-label="Chat messages">
        {!compact && empty && <div className="welcome">
          <div className="hero-icon"><Sparkles size={28} /></div>
          <h2>What can I help with?</h2>
          <p>Upload a PDF or select a document from your library to start.</p>
        </div>}
        {turns.map((turn, index) => {
          const summary = turn.answer_origin === 'extractive' ||
            ((turn.tool === 'summary' || turn.tool === 'comparison') && turn.answer_origin)
          const groups = summary ? groupCitations(turn.citations) : []
          const openSource = openPage ? source => openPage(source, turn.citations) : undefined
          const sources = turn.inline_sources || []
          const oneDocument = new Set(groups.map(page => page[0].document_id)).size === 1
          const plainAnswer = summary ? turn.answer.replace(/\[source:(\d+)\]/g, (_, number) => {
            const source = sources[Number(number) - 1]
            return source ? '(' + source.document_name + ', p. ' + source.page + ')' : ''
          }) : turn.answer
          function sourceButton(index, key) {
            const source = sources[index]
            if (!source) return null
            const available = openSource && documents?.some(doc => doc.id === source.document_id)
            const caption = oneDocument
              ? 'Page ' + source.page : source.document_name + ' · Page ' + source.page
            const label = oneDocument ? source.document_name + ', ' + caption : caption
            return available ? <button key={key} type="button" className="summary-source page-chip"
              title={label} aria-label={'Open ' + label} onClick={() => openSource(source)}>{caption}</button>
              : <span key={key} className="summary-source page-chip" title={label}>{caption}</span>
          }
          return <article className="turn" key={index}>
            <div className="question-bubble">{turn.question}</div>
            <div className="answer">
              <div className="answer-label"><Sparkles size={16} /> {turn.answer_origin === 'extractive' ? (turn.tool === 'search' || turn.tool === 'questions' ? 'Extractive answer · Private' : 'Extractive summary · Private') :
                turn.answer_origin === 'gemini_extractive' ? 'Gemini summary · Verified excerpts' :
                turn.answer_origin === 'gemini' ? (turn.tool === 'comparison' ? 'Gemini comparison' : 'Gemini summary') :
                turn.model_calls > 0 ? 'Gemini answer' :
                turn.tool === 'catalog' ? 'Extracted from your PDFs' :
                turn.model_calls === 0 && turn.tool === 'search' ? 'Private document retrieval' : PRODUCT_NAME}</div>
              {turn.support && <p className="answer-support" data-support={turn.support}>Evidence: {({ supported: turn.model_calls === 0 && turn.tool === 'search' ? 'Relevant passages' : 'Supported by source checks', partial: 'Partial support', insufficient: 'Insufficient evidence', unavailable: 'Verification unavailable' })[turn.support]}</p>}
              <div className="markdown"><AnswerMarkdown answer={turn.answer} copy={copyAnswer}
                citationButton={summary ? sourceButton : undefined} /></div>
              <div className="answer-actions">
                {!!turn.citations.length && !openPage && <button type="button" className="button text-button"
                  onClick={() => showSources(turn.citations)}><FileSearch size={15} /> {turn.citations.length} {turn.citations.length === 1 ? 'source' : 'sources'}</button>}
                <button type="button" className="icon-button" aria-label="Copy answer" title="Copy answer" onClick={() => copyAnswer(plainAnswer)}><Copy size={16} /></button>
                {index === turns.length - 1 && <button type="button" className="icon-button" aria-label="Regenerate answer" title="Regenerate answer" disabled={busy} onClick={regenerate}><RotateCw size={16} /></button>}
              </div>
              {!!groups.length && openSource && <SummaryEvidence pages={groups} openPage={openSource} documents={documents} preview={preview} />}
              {!summary && !!turn.citations.length && openPage && <details className="chat-citations">
                <summary>{turn.citations.length} {turn.citations.length === 1 ? 'source' : 'sources'}</summary>
                <CitationList citations={turn.citations} documents={documents} openPage={source => openPage(source, turn.citations)} preview={preview} compact />
              </details>}
              {!!turn.suggestions?.length && <div className="actions">{turn.suggestions.map(item =>
                <button key={item} type="button" className="button secondary" onClick={() => setQuestion(item)}>{item}</button>)}</div>}
              {!!turn.keywords?.length && <div className="actions">{turn.keywords.map(item =>
                <button key={item} type="button" className="button secondary" onClick={() => searchKeyword?.(item)}>{item}</button>)}</div>}
            </div>
          </article>
        })}
        {pendingAnswer && <div className="answer chat-pending"><div className="answer-label"><Sparkles size={16} /> {PRODUCT_NAME}</div>
          <p>{pendingAnswer}</p></div>}
        {busy && <div className="loading" role="status"><span>{loadingHistory ? 'Loading conversation…' : progress || 'Searching documents and drafting an answer…'}</span>
          {cancel && !compact && <button type="button" className="button secondary" onClick={cancel}><Square size={13} /> Stop</button>}<div /><div /></div>}
      </div>
      {showLatest && <button type="button" className="button secondary scroll-latest" onClick={goToLatest}><ArrowDown size={15} /> Latest message</button>}
      {compact && empty && <div className="chat-welcome">
        <h2>What can I help with?</h2>
        {!selectedCount && <p>Attach a PDF to ask a question.</p>}
      </div>}
      <form className="composer" onSubmit={event => {
        event.preventDefault()
        if (!canSend) return
        if (geminiDisclosure.current) geminiDisclosure.current.open = false
        goToLatest()
        ask()
      }}>
        {offline && <p className="chat-offline" role="status"><WifiOff size={15} /> You’re offline. Your draft is still here.</p>}
        {uploadState && <p className="composer-upload" role="status">
          {stageLabels[uploadState.stage] ?? 'Processing'} {uploadState.current} of {uploadState.total} · {uploadState.name}
        </p>}
        <div className="composer-box">
        {attach && selectedDocuments.length > 0 && <ul className="selected-pdfs" aria-label="Selected PDFs">
          {selectedDocuments.slice(0, 3).map(doc => <li key={doc.id}>
            <span title={doc.name}>{doc.name}</span>
            <button type="button" className="icon-button" aria-label={'Remove ' + doc.name + ' from selection'}
              title="Remove selection" disabled={busy} onClick={() => unselect(doc.id)}>×</button>
          </li>)}
          {selectedDocuments.length > 3 && <li>+{selectedDocuments.length - 3} more</li>}
        </ul>}
        {!compact && consent}
        <div className="composer-input">
          <textarea ref={textarea} aria-label="Ask about your PDFs" placeholder="Ask anything about your documents" value={question}
            onChange={event => setQuestion(event.target.value)} rows={1} maxLength={2000}
            onKeyDown={event => {
              if (event.key === 'Enter' && !event.shiftKey && !event.altKey && !event.nativeEvent.isComposing && canSend) {
                event.preventDefault()
                event.currentTarget.form?.requestSubmit()
              }
            }} />
          {!compact && send}
        </div>
        {compact && <div className="composer-actions">
          {attach && <button type="button" className="icon-button attach-pdfs" onClick={attach} disabled={busy}
            title="Attach PDFs" aria-label="Attach PDFs"><Plus size={19} /></button>}
          {consent && <details className="generation-options" ref={geminiDisclosure}>
            <summary>{geminiConsent ? 'Gemini on for this request' : 'Use Gemini'}</summary>
            {consent}
          </details>}
          {send}
        </div>}
        </div>
        {!empty && compact && <p className="composer-note">Check important answers against their sources.</p>}

      </form>
    </section>
  )
}
