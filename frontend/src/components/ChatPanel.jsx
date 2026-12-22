import { ArrowDown, ArrowUp, BookOpen, Copy, FileSearch, Files, ListChecks, Paperclip, RotateCw, Sparkles, Square, Trash2, WifiOff } from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'
import { PRODUCT_NAME } from '../brand'
import AnswerMarkdown from './AnswerMarkdown'
import AiControls from './AiControls'
import CitationList from './CitationList'
import { stageLabels } from './DocumentSidebar'

const suggestions = [
  { icon: ListChecks, label: 'Summarize a document', tool: 'summary', question: 'Summarize the selected documents.' },
  { icon: BookOpen, label: 'Explain the main idea', tool: 'auto', question: 'What is the main idea of the selected documents?' },
  { icon: Files, label: 'Compare documents', tool: 'comparison', question: 'What are the main similarities and differences across the selected PDFs?' },
  { icon: ListChecks, label: 'Generate study questions', tool: 'questions', question: 'Generate study questions from the selected documents.' },
  { icon: FileSearch, label: 'Find key details', tool: 'search', question: 'What dates or deadlines are stated in the selected documents?' },
]

export default function ChatPanel({ turns, question, setQuestion, ask, regenerate, clear, busy, selectedCount, showSources, notify,
  options, setOptions, progress, cancel, exportConversation, searchKeyword, geminiConsent, setGeminiConsent, documents, openPage, preview,
  selectedDocuments = [], attach, unselect, uploadState, offline = false, loadingHistory = false, pendingAnswer = '', serviceStatus }) {
  const textarea = useRef(null)
  const feed = useRef(null)
  const following = useRef(true)
  const geminiDisclosure = useRef(null)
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

  const compact = Boolean(serviceStatus)
  const empty = turns.length === 0 && !busy
  const chips = <div className="suggestions" aria-label="Suggested tasks">
    {suggestions.map(({ icon: Icon, label, question: suggestion, tool }) => (
      <button type="button" key={label} disabled={tool === 'comparison' && selectedCount < 2}
        onClick={() => {
          setOptions?.({ tool })
          setQuestion(suggestion)
          textarea.current?.focus()
        }}><Icon size={16} />{label}</button>
    ))}
  </div>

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
      <div className="panel-title chat-toolbar">
        {compact ? <p className="assistant-status" role="status" data-connected={serviceStatus === 'API connected'}>{serviceStatus}</p>
          : <><Sparkles size={18} /><h2>Conversation</h2></>}
        {exportConversation && <details className="export-menu"><summary>Export</summary><select aria-label="Export conversation" value="" onChange={event => exportConversation(event.target.value)}>
          <option value="" disabled>Format</option><option value="md">Markdown</option>
          <option value="txt">Text</option><option value="pdf">PDF</option>
        </select></details>}
        {(!compact || !empty) && <button className="icon-button clear-chat" type="button" aria-label="Clear chat" title="Clear chat" disabled={busy || turns.length === 0} onClick={clear}><Trash2 size={17} /></button>}
      </div>
      <div className="chat-body" ref={feed} onScroll={trackScroll} aria-label="Chat messages">
        {!compact && empty && <div className="welcome">
          <div className="hero-icon"><Sparkles size={28} /></div>
          <h2>What would you like to find in your PDFs?</h2>
          <p>Upload a PDF or select a document from your library to start.</p>
          {chips}
        </div>}
        {turns.map((turn, index) => (
          <article className="turn" key={index}>
            <div className="question-bubble">{turn.question}</div>
            <div className="answer">
              <div className="answer-label"><Sparkles size={16} /> {PRODUCT_NAME}</div>
              {turn.support && <p className="answer-support" data-support={turn.support}>Evidence: {({ supported: 'Supported by source checks', partial: 'Partial support', insufficient: 'Insufficient evidence', unavailable: 'Verification unavailable' })[turn.support]}</p>}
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
          {cancel && !compact && <button type="button" className="button secondary" onClick={cancel}><Square size={13} /> Stop</button>}<div /><div /></div>}
      </div>
      {showLatest && <button type="button" className="button secondary scroll-latest" onClick={goToLatest}><ArrowDown size={15} /> Latest message</button>}
      {compact && empty && <div className="chat-welcome">
        <h2>What are you reading?</h2>
        <p>{selectedCount ? 'Ask a question or choose a task for your selected PDFs.' : 'Add a PDF to search its contents or ask a question.'}</p>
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
          <textarea ref={textarea} aria-label="Ask about your PDFs" placeholder="Ask a question about your PDFs..." value={question}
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
            title="Attach PDFs" aria-label="Attach PDFs"><Paperclip size={18} /></button>}
          {options && <AiControls options={options} setOptions={setOptions} setQuestion={setQuestion} disabled={busy} />}
          {consent && <details className="generation-options" ref={geminiDisclosure}>
            <summary>{geminiConsent ? 'Gemini enabled' : 'Private search'}</summary>
            {consent}
          </details>}
          {send}
        </div>}
        </div>
        {compact && empty && chips}
        {!empty && compact && <p className="composer-note">Check important answers against their sources.</p>}

      </form>
    </section>
  )
}
