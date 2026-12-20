import { ArrowUp, BookOpen, Copy, FileSearch, ListChecks, RotateCw, Sparkles, Trash2 } from 'lucide-react'
import { PRODUCT_NAME } from '../brand'
import Markdown from 'react-markdown'
import AiControls from './AiControls'
import CitationList from './CitationList'

const suggestions = [
  { icon: ListChecks, label: 'Find the key takeaways', question: 'What are the key takeaways from the selected documents?' },
  { icon: FileSearch, label: 'Find dates and deadlines', question: 'What dates or deadlines are stated in the selected documents?' },
  { icon: BookOpen, label: 'Explain the main idea', question: 'What is the main idea of the selected documents?' },
]

export default function ChatPanel({ turns, question, setQuestion, ask, regenerate, clear, busy, selectedCount, showSources, notify,
  options, setOptions, progress, cancel, exportConversation, searchKeyword, geminiConsent, setGeminiConsent, documents, openPage, preview }) {
  async function copyAnswer(value) {
    try {
      await navigator.clipboard.writeText(value)
      notify('Answer copied.')
    } catch {
      notify('Clipboard unavailable. You can select and copy the answer.', true)
    }
  }

  return (
    <section className="panel chat" aria-label="Document chat">
      <div className="panel-title">
        <Sparkles size={18} /><h2>Conversation</h2>
        {exportConversation && <details className="export-menu"><summary>Export</summary><select aria-label="Export conversation" value="" onChange={event => exportConversation(event.target.value)}>
          <option value="" disabled>Format</option><option value="md">Markdown</option>
          <option value="txt">Text</option><option value="pdf">PDF</option>
        </select></details>}
        <button className="icon-button clear-chat" type="button" aria-label="Clear chat" title="Clear chat" disabled={busy || turns.length === 0} onClick={clear}><Trash2 size={17} /></button>
      </div>
      <div className="chat-body" aria-live="polite">
        {turns.length === 0 && !busy && (
          <div className="welcome">
            <div className="hero-icon"><Sparkles size={28} /></div>
            <h2>What would you like to find in your PDFs?</h2>
            <p>{selectedCount ? 'Ask a question and follow the answer back to its source.' : 'Upload a PDF or select a document from your library to start.'}</p>
            <div className="suggestions">
              {suggestions.map(({ icon: Icon, label, question: suggestion }) => (
                <button type="button" key={label} onClick={() => setQuestion(suggestion)}><Icon size={17} />{label}</button>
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
              <div className="markdown"><Markdown skipHtml disallowedElements={['img', 'a']} unwrapDisallowed>{turn.answer}</Markdown></div>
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
        {busy && <div className="loading" role="status"><span>{progress || 'Searching documents and drafting an answer…'}</span>
          {cancel && <button type="button" className="button secondary" onClick={cancel}>Cancel</button>}<div /><div /></div>}
      </div>
      <form className="composer" onSubmit={event => { event.preventDefault(); ask() }}>
        {options && <AiControls options={options} setOptions={setOptions} setQuestion={setQuestion} disabled={busy} />}
        {geminiConsent !== undefined && <label className="workspace-declaration gemini-declaration">
          <input type="checkbox" checked={geminiConsent} disabled={busy} onChange={event => setGeminiConsent(event.target.checked)} />
          <span>Use Gemini for this request. I confirm this is eligible developer use and I have the rights to share these questions, recent questions and excerpts with Google. They contain no personal, sensitive or confidential information. Google may use them to improve its products, and humans may review them.</span>
        </label>}
        <div className="composer-input">
          <textarea aria-label="Ask about your PDFs" placeholder="Ask a question about your PDFs..." value={question} onChange={event => setQuestion(event.target.value)} rows={2} maxLength={2000} />
          <button type="submit" className="button primary send" aria-label="Send question" disabled={busy || !question.trim() ||
            selectedCount < (options?.tool === 'comparison' ? 2 : 1)}><ArrowUp size={21} /></button>
        </div>
        <div className="composer-meta"><span>{selectedCount} {selectedCount === 1 ? 'PDF' : 'PDFs'} selected</span><span>{geminiConsent === undefined
          ? 'Questions and relevant PDF excerpts may be sent to Google Gemini. Verify important answers against their sources.'
          : 'Leave Gemini off to search your PDFs privately and see cited passages. Verify important answers against their sources.'}</span></div>
      </form>
    </section>
  )
}
