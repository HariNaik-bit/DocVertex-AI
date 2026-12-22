import { ArrowDown, ArrowUp, BookOpen, Copy, FileSearch, Files, ListChecks, Paperclip, RotateCw, Sparkles, Square, Trash2, WifiOff } from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'
import { PRODUCT_NAME } from '../brand'
import AnswerMarkdown from './AnswerMarkdown'
import AiControls from './AiControls'
import CitationList from './CitationList'

const suggestions = [
  { icon: ListChecks, label: 'Find the key takeaways', question: 'What are the key takeaways from the selected documents?' },
  { icon: FileSearch, label: 'Find dates and deadlines', question: 'What dates or deadlines are stated in the selected documents?' },
  { icon: BookOpen, label: 'Explain the main idea', question: 'What is the main idea of the selected documents?' },
]

export default function ChatPanel({ turns, question, setQuestion, ask, regenerate, clear, busy, selectedCount, showSources, notify,
  options, setOptions, progress, cancel, exportConversation, searchKeyword, geminiConsent, setGeminiConsent, documents, openPage, preview,
  selectedDocuments = [], attach, offline = false, loadingHistory = false, pendingAnswer = '', serviceStatus }) {
  const textarea = useRef(null)
  const feed = useRef(null)
  const following = useRef(true)
  const [showLatest, setShowLatest] = useState(false)
  const canSend = !busy && !offline && Boolean(question.trim()) && selectedCount >= (options?.tool === 'comparison' ? 2 : 1)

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

  const chips = selectedCount > 1 ? [...suggestions.slice(0, 2), {
    icon: Files, label: 'Compare selected PDFs',
    question: 'What are the main similarities and differences across the selected PDFs?',
  }] : suggestions

  async function copyAnswer(value, message = 'Answer copied.') {
    try {
      await navigator.clipboard.writeText(value)
      notify(message)
    } catch {
      notify('Clipboard unavailable. You can select and copy the answer.', true)
    }
  }

  return (
    <section className="panel chat" aria-label="Document chat">
      <div className="panel-title">
        {serviceStatus ? <>
          <span className="assistant-mark" aria-hidden="true"><Sparkles size={18} /></span>
          <div className="assistant-heading"><h2>DocVertex Assistant</h2>
            <p className="assistant-status" role="status" data-connected={serviceStatus === 'API connected'}>{serviceStatus}</p>
          </div>
        </> : <><Sparkles size={18} /><h2>Conversation</h2></>}
        {exportConversation && <details className="export-menu"><summary>Export</summary><select aria-label="Export conversation" value="" onChange={event => exportConversation(event.target.value)}>
          <option value="" disabled>Format</option><option value="md">Markdown</option>
          <option value="txt">Text</option><option value="pdf">PDF</option>
        </select></details>}
        <button className="icon-button clear-chat" type="button" aria-label="Clear chat" title="Clear chat" disabled={busy || turns.length === 0} onClick={clear}><Trash2 size={17} /></button>
      </div>
      <div className="chat-body" ref={feed} onScroll={trackScroll} aria-label="Chat messages">
        {turns.length === 0 && !busy && (
          <div className="welcome">
            <div className="hero-icon"><Sparkles size={28} /></div>
            <h2>What would you like to find in your PDFs?</h2>
            <p>{selectedCount ? 'Ask a question and follow the answer back to its source.' : 'Upload a PDF or select a document from your library to start.'}</p>
            <div className="suggestions">
              {chips.map(({ icon: Icon, label, question: suggestion }) => (
                <button type="button" disabled={!selectedCount} key={label} onClick={() => { setQuestion(suggestion); textarea.current?.focus() }}><Icon size={17} />{label}</button>
              ))}
            </div>
          </div>
        )}
        {turns.map((turn, index) => (
          <article className="turn" key={index}>
            <div className="question-bubble">{turn.question}</div>
            <div className="answer">
              <div className="answer-label"><Sparkles size={16} /> {PRODUCT_NAME}</div>
              {turn.support && <p className="muted">Evidence: {({ supported: 'Supported by source checks', partial: 'Partial support', insufficient: 'Insufficient evidence', unavailable: 'Verification unavailable' })[turn.support]}</p>}
              <div className="markdown"><AnswerMarkdown answer={turn.answer} copy={copyAnswer} /></div>
              <div className="answer-actions">
                {!!turn.citations.length && !openPage && <button type="button" className="button text-button"
                  onClick={() => showSources(turn.citations)}><FileSearch size={15} /> {turn.citations.length} {turn.citations.length === 1 ? 'source' : 'sources'}</button>}
                <button type="button" className="icon-button" aria-label="Copy answer" title="Copy answer" onClick={() => copyAnswer(turn.answer)}><Copy size={16} /></button>
                {index === turns.length - 1 && <button type="button" className="icon-button" aria-label="Regenerate answer" title="Regenerate answer" disabled={busy} onClick={regenerate}><RotateCw size={16} /></button>}
              </div>
              {!!turn.citations.length && openPage && <details className="chat-citations">
                <summary>{turn.citations.length} {turn.citations.length === 1 ? 'source' : 'sources'}</summary>
                <CitationList citations={turn.citations} documents={documents} openPage={source => openPage(source, turn.citations)} preview={preview} compact />
              </details>}
              {!!turn.suggestions?.length && <div className="actions">{turn.suggestions.map(item =>
                <button key={item} type="button" className="button secondary" onClick={() => {
                  setOptions?.(previous => ({ ...previous, tool: 'auto' }))
                  setQuestion(item)
                }}>{item}</button>)}</div>}
              {!!turn.keywords?.length && <div className="actions">{turn.keywords.map(item =>
                <button key={item} type="button" className="button secondary" onClick={() => searchKeyword?.(item)}>{item}</button>)}</div>}
            </div>
          </article>
        ))}
        {pendingAnswer && <div className="answer chat-pending"><div className="answer-label"><Sparkles size={16} /> {PRODUCT_NAME}</div>
          <p>{pendingAnswer}</p></div>}
        {busy && <div className="loading" role="status"><span>{loadingHistory ? 'Loading conversation…' : progress || 'Searching documents and drafting an answer…'}</span>
          {cancel && <button type="button" className="button secondary" onClick={cancel}><Square size={13} /> Stop</button>}<div /><div /></div>}
      </div>
      {showLatest && <button type="button" className="button secondary scroll-latest" onClick={goToLatest}><ArrowDown size={15} /> Latest message</button>}
      <form className="composer" onSubmit={event => { event.preventDefault(); if (canSend) { goToLatest(); ask() } }}>
        {offline && <p className="chat-offline" role="status"><WifiOff size={15} /> You’re offline. Your draft is still here.</p>}
        {attach && <div className="attachment-row">
          <button type="button" className="button secondary attach-pdfs" onClick={attach} disabled={busy}><Paperclip size={15} /> Attach PDFs</button>
          <ul aria-label="Selected PDFs">{selectedDocuments.slice(0, 2).map(doc => <li key={doc.id} title={doc.name}>{doc.name}</li>)}
            {selectedDocuments.length > 2 && <li>+{selectedDocuments.length - 2} more</li>}</ul>
        </div>}
        {options && <AiControls options={options} setOptions={setOptions} setQuestion={setQuestion} disabled={busy} />}
        {geminiConsent !== undefined && <label className="workspace-declaration gemini-declaration">
          <input type="checkbox" checked={geminiConsent} disabled={busy} onChange={event => setGeminiConsent(event.target.checked)} />
          <span>Use Gemini for this request. I confirm this is eligible developer use and I have the rights to share these questions, recent questions and excerpts with Google. They contain no personal, sensitive or confidential information. Google may use them to improve its products, and humans may review them.</span>
        </label>}
        <div className="composer-input">
          <textarea ref={textarea} aria-label="Ask about your PDFs" placeholder="Ask a question about your PDFs..." value={question}
            onChange={event => setQuestion(event.target.value)} rows={1} maxLength={2000}
            onKeyDown={event => {
              if (event.key === 'Enter' && !event.shiftKey && !event.altKey && !event.nativeEvent.isComposing && canSend) {
                event.preventDefault()
                event.currentTarget.form?.requestSubmit()
              }
            }} />
          <button type="submit" className="button primary send" aria-label="Send question" disabled={!canSend}><ArrowUp size={21} /></button>
        </div>
        <div className="composer-meta"><span>{selectedCount} {selectedCount === 1 ? 'PDF' : 'PDFs'} selected</span><span>{geminiConsent === undefined
          ? 'Questions and relevant PDF excerpts may be sent to Google Gemini. Verify important answers against their sources.'
          : 'Leave Gemini off to search your PDFs privately and see cited passages. Verify important answers against their sources.'}</span></div>
      </form>
    </section>
  )
}
