import { useEffect, useRef, useState } from 'react'
import { CircleCheck, Moon, PanelLeft, PanelRight, Plus, Sun, X } from 'lucide-react'
import { EXPORT_BASENAME, PRODUCT_NAME } from '../brand'
import { BrandMark } from '../components/DocumentArt'
import ConfirmDialog from '../components/ConfirmDialog'
import ChatPanel from '../components/ChatPanel'
import DocumentSidebar from '../components/DocumentSidebar'
import EvidencePanel from '../components/EvidencePanel'
import ConversationList from '../components/ConversationList'
import ContentSearch from '../components/ContentSearch'
import { useRelease } from '../ReleaseAccess'
import { request, requestBlob, requestChatStream, uploadPdf } from '../services/api'
import '../workspace.css'

export default function Workspace({ persistent = false, view = 'chat', path = '/chat', navigate, navigation, routeName, children }) {
  const restricted = useRelease()
  const [geminiConsent, setGeminiConsent] = useState(false)
  const [documents, setDocuments] = useState([])
  const [selected, setSelected] = useState([])
  const [uploadState, setUploadState] = useState(null)
  const [turns, setTurns] = useState([])
  const [progress, setProgress] = useState('')
  const [pendingAnswer, setPendingAnswer] = useState('')
  const generation = useRef(null)
  const retry = useRef(null)
  const [question, setQuestion] = useState('')
  const [busy, setBusy] = useState(false)
  const uploading = useRef(false)
  const asking = useRef(false)
  const selectionRestored = useRef(false)
  const [citations, setCitations] = useState([])
  const [preview, setPreview] = useState(null)
  const [expanded, setExpanded] = useState(false)
  const [evidenceOpen, setEvidenceOpen] = useState(null)
  const [navigationOpen, setNavigationOpen] = useState(() => localStorage.getItem('docvertex-sidebar') !== 'collapsed')
  const [drawerMode, setDrawerMode] = useState(null)
  const [conversationRevision, setConversationRevision] = useState(0)
  const [savingChat, setSavingChat] = useState(false)
  const [offline, setOffline] = useState(() => navigator.onLine === false)
  const drawer = useRef(null)
  const drawerTrigger = useRef(null)
  const chatView = view === 'chat'
  const documentsView = view === 'documents'
  const documentRoute = chatView || documentsView
  const [tablet, setTablet] = useState(() => window.matchMedia?.('(max-width: 960px)').matches ?? false)
  const [evidenceWidth, setEvidenceWidth] = useState(40)
  const grid = useRef(null)
  const readerTrigger = useRef(null)
  const drag = useRef(null)
  const showEvidence = documentRoute && (evidenceOpen ?? !persistent)
  const drawerOpen = Boolean(drawerMode)
  const readerInPanel = showEvidence && (!persistent || !tablet)

  useEffect(() => {
    const syncNetwork = () => setOffline(navigator.onLine === false)
    window.addEventListener('online', syncNetwork)
    window.addEventListener('offline', syncNetwork)
    return () => {
      window.removeEventListener('online', syncNetwork)
      window.removeEventListener('offline', syncNetwork)
    }
  }, [])

  useEffect(() => {
    if (!drawerOpen || !drawer.current) return
    const dialog = drawer.current
    if (!dialog.open) {
      if (dialog.showModal) dialog.showModal()
      else dialog.setAttribute('open', '')
    }
    return () => {
      if (dialog.open) {
        if (dialog.close) dialog.close()
        else dialog.removeAttribute('open')
      }
    }
  }, [drawerOpen])

  useEffect(() => {
    drawer.current?.querySelector('.drawer-heading button')?.focus()
  }, [drawerMode])

  useEffect(() => {
    const tabletQuery = window.matchMedia?.('(max-width: 960px)')
    const synchronize = () => setTablet(tabletQuery?.matches ?? false)
    tabletQuery?.addEventListener?.('change', synchronize)
    return () => tabletQuery?.removeEventListener?.('change', synchronize)
  }, [])

  useEffect(() => {
    if (persistent) localStorage.setItem('docvertex-sidebar', navigationOpen ? 'expanded' : 'collapsed')
  }, [persistent, navigationOpen])

  useEffect(() => { setDrawerMode(null) }, [path])

  useEffect(() => {
    if (!tablet && drawerMode === 'chats') setDrawerMode(null)
  }, [tablet, drawerMode])

  const [confirmation, setConfirmation] = useState(null)
  const [loadAttempt, setLoadAttempt] = useState(0)
  const [toast, setToast] = useState(null)
  const [status, setStatus] = useState('Connecting…')
  const [theme, setTheme] = useState(() => localStorage.getItem('askmydocs-theme') ?? 'light')
  const [loadingHistory, setLoadingHistory] = useState(false)
  const conversationId = persistent && view === 'chat' ? path.split('/')[2] : null
  const documentId = persistent && view === 'documents' ? path.split('/')[2] : null
  const attached = documents.filter(doc => selected.includes(doc.id))
  const availableSelection = attached.map(doc => doc.id)
  const readerDocuments = attached.some(doc => doc.id === preview?.document_id) || !preview
    ? attached : [...attached, ...documents.filter(doc => doc.id === preview.document_id)]

  useEffect(() => {
    if (!documentRoute) return
    const controller = new AbortController()
    const options = { signal: controller.signal }
    setStatus('Connecting…')
    Promise.all([request('/health', options), request('/api/documents', options)])
      .then(([, docs]) => {
        if (controller.signal.aborted) return
        setDocuments(docs)
        if (!selectionRestored.current) setSelected(docs.map(doc => doc.id))
        setStatus('API connected')
      })
      .catch(() => { if (!controller.signal.aborted) setStatus('API unavailable') })
    return () => controller.abort()
  }, [documentRoute, loadAttempt])

  useEffect(() => {
    if (!persistent) return
    generation.current?.abort()
    generation.current = null
    asking.current = false
    retry.current = null
    setBusy(false)
    setProgress('')
    setPendingAnswer('')
    setExpanded(false)
    setEvidenceOpen(false)
    setTurns([])
    setQuestion('')
    setGeminiConsent(false)
    setCitations([])
    setPreview(null)
    if (!conversationId) { setLoadingHistory(false); return }
    const controller = new AbortController()
    setLoadingHistory(true)
    request(`/api/conversations/${conversationId}/messages`, { signal: controller.signal })
      .then(messages => {
        if (controller.signal.aborted) return
        const restored = []
        messages.forEach((message, index) => {
          const question = messages[index - 1]
          if (message.role === 'assistant' && question?.role === 'user') {
            const assessment = message.assessment || {}
            const bullets = message.content.split('\n').filter(line => line.startsWith('- ')).map(line => line.slice(2))
            restored.push({ question: question.content, answer: message.content, ...assessment,
              options: assessment.controls,
              suggestions: assessment.tool === 'questions' ? bullets : [],
              keywords: assessment.tool === 'keywords' ? bullets : [],
              documentIds: question.document_ids, citations: message.citations })
          }
        })
        setTurns(restored)
        setCitations(restored.at(-1)?.citations ?? [])
        if (restored.length) {
          selectionRestored.current = true
          setSelected(restored.at(-1).documentIds)
        }
      })
      .catch(error => { if (!controller.signal.aborted) notify(error.message, true) })
      .finally(() => { if (!controller.signal.aborted) setLoadingHistory(false) })
    return () => controller.abort()
  }, [persistent, view, conversationId])

  useEffect(() => {
    if (!documentId) return
    const doc = documents.find(item => item.id === documentId)
    if (doc) {
      setPreview({ document_id: doc.id, document_name: doc.name, page: 1 })
      setEvidenceOpen(true)
      if (tablet) setExpanded(true)
    }
  }, [documentId, documents, tablet])

  useEffect(() => {
    if (!persistent) localStorage.setItem('askmydocs-theme', theme)
  }, [theme, persistent])

  useEffect(() => {
    if (!toast || toast.error) return
    const timeout = setTimeout(() => setToast(null), 4500)
    return () => clearTimeout(timeout)
  }, [toast])

  function notify(message, error = false) {
    setToast({ message, error })
  }

  async function upload(files, eligibleDocuments = false) {
    const queue = Array.from(files)
    if (!queue.length || uploading.current) return
    uploading.current = true
    const failures = []
    let added = 0
    for (const [index, file] of queue.entries()) {
      const progress = { name: file.name, current: index + 1, total: queue.length, stage: 'uploading' }
      setUploadState(progress)
      try {
        if (!file.name.toLowerCase().endsWith('.pdf')) throw new Error('Choose a PDF file.')
        const doc = await uploadPdf(file, status => setUploadState({ ...progress, ...status }), eligibleDocuments)
        setDocuments(items => [...items, doc])
        setSelected(ids => [...ids, doc.id])
        added++
      } catch (error) {
        failures.push(`${file.name} — ${error.message}`)
      }
    }
    uploading.current = false
    setUploadState(null)
    const success = added ? `${added} ${added === 1 ? 'PDF' : 'PDFs'} indexed. ` : ''
    notify(success + failures.join(' '), failures.length > 0)
  }

  async function remove(doc) {
    try {
      await request(`/api/documents/${doc.id}`, { method: 'DELETE' })
      setDocuments(items => items.filter(item => item.id !== doc.id))
      setSelected(ids => ids.filter(id => id !== doc.id))
      setPreview(current => current?.document_id === doc.id ? null : current)
      notify('PDF removed.')
    } catch (error) {
      notify(error.message, true)
    }
  }

  function showSources(sources, reveal = false) {
    setCitations(sources)
    const first = sources.find(source => documents.some(doc => doc.id === source.document_id))
    setPreview(first ? { ...first, navigation: 'matches' } : null)
    if (persistent && !first) setEvidenceOpen(false)
    else if (reveal && first) {
      setEvidenceOpen(true)
      if (persistent && tablet) setExpanded(true)
    }
  }

  function openPage(source, sources = citations) {
    if (drawerOpen) closeDrawer()
    setCitations(sources)
    setPreview({ ...source, navigation: source.excerpt ? 'matches' : 'all' })
    setEvidenceOpen(true)
    if (persistent && tablet) setExpanded(true)
  }

  function closeEvidence() {
    setExpanded(false)
    setEvidenceOpen(false)
    requestAnimationFrame(() => readerTrigger.current?.focus())
  }

  function selectReaderDocument(id) {
    const doc = readerDocuments.find(item => item.id === id)
    if (doc) setPreview({ document_id: doc.id, document_name: doc.name, page: 1, navigation: 'all' })
  }

  function viewPdf() {
    if (!preview) {
      const source = citations.find(item => documents.some(doc => doc.id === item.document_id))
      if (source) setPreview({ ...source, navigation: 'matches' })
      else if (attached.length) selectReaderDocument(attached[0].id)
      else return
    }
    if (tablet) setExpanded(true)
    setEvidenceOpen(true)
  }

  const resizeEvidence = value => setEvidenceWidth(Math.max(30, Math.min(56, value)))

  function startResize(event) {
    const width = grid.current?.clientWidth
    if (!width || event.button !== 0) return
    event.currentTarget.setPointerCapture?.(event.pointerId)
    drag.current = { pointer: event.pointerId, x: event.clientX, width, initial: evidenceWidth }
  }

  function moveResize(event) {
    if (drag.current?.pointer !== event.pointerId) return
    const { x, width, initial } = drag.current
    resizeEvidence(Math.round(initial + (x - event.clientX) / width * 100))
  }

  async function conversationAction(action) {
    setSavingChat(true)
    try {
      await action()
      setConversationRevision(value => value + 1)
      return true
    } catch (error) {
      notify(error.message, true)
      return false
    } finally {
      setSavingChat(false)
    }
  }

  async function ask(regenerate = false) {
    if (asking.current || loadingHistory || offline) return
    const prior = regenerate ? turns.slice(0, -1) : turns
    const userQuestion = regenerate ? turns.at(-1)?.question : question.trim()
    const documentIds = (regenerate ? turns.at(-1)?.documentIds : selected)
      ?.filter(id => documents.some(doc => doc.id === id))
    if (!userQuestion || !documentIds?.length) return
    asking.current = true
    setBusy(true)
    setProgress('')
    setPendingAnswer('')
    const controller = new AbortController()
    generation.current = controller
    try {
      const body = {
        question: userQuestion, document_ids: documentIds,
        ...(persistent || restricted ? { gemini_consent: geminiConsent } : {}),
        ...(persistent ? { ...(regenerate ? (turns.at(-1)?.options || {}) : {}),
          conversation_id: conversationId || null, regenerate } :
          { previous_questions: prior.slice(-3).map(turn => turn.question) }),
      }
      const key = JSON.stringify(body)
      if (retry.current?.key !== key) retry.current = { key, id: crypto.randomUUID() }
      const result = persistent ? await requestChatStream({ ...body, request_id: retry.current.id },
        controller.signal, setProgress, text => {
          if (!controller.signal.aborted) setPendingAnswer(answer => answer + text)
        }) : await request('/api/chat/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: key,
      })
      if (controller.signal.aborted || generation.current !== controller) return
      retry.current = null
      setGeminiConsent(false)
      setTurns([...prior, { ...result, question: userQuestion, documentIds, options: regenerate ? turns.at(-1)?.options : undefined }])
      if (!regenerate) setQuestion(current => current.trim() === userQuestion ? '' : current)
      showSources(result.citations)
      if (persistent) {
        if (result.conversation_id !== conversationId) navigate(`/chat/${result.conversation_id}`)
        setConversationRevision(value => value + 1)
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        setGeminiConsent(false)
        notify(error.message, true)
      }
    } finally {
      if (generation.current === controller) {
        asking.current = false
        generation.current = null
        setPendingAnswer('')
        setBusy(false)
      }
    }
  }

  useEffect(() => () => generation.current?.abort(), [])

  async function exportConversation(format) {
    try {
      let filename = EXPORT_BASENAME + '.' + format
      const blob = await requestBlob('/api/conversations/' + conversationId + '/export?format=' + format, undefined, {
        readHeaders: headers => {
          const name = headers.get('Content-Disposition')?.match(/^attachment; filename="([\w-]{1,100}\.(?:md|txt|pdf))"$/)?.[1]
          if (name?.startsWith(EXPORT_BASENAME + '-') && name.endsWith('.' + format)) filename = name
        },
      })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = filename
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (error) {
      notify(error.message, true)
    }
  }

  async function searchKeyword(query) {
    try {
      const results = await request('/api/documents/search', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query, document_ids: availableSelection }),
      })
      showSources(results, true)
    } catch (error) {
      notify(error.message, true)
    }
  }

  async function clear() {
    if (persistent && conversationId) {
      try {
        await request(`/api/conversations/${conversationId}/messages`, { method: 'DELETE' })
      } catch (error) {
        notify(error.message, true)
        return
      }
    }
    setTurns([])
    setQuestion('')
    showSources([])
  }

  function openDrawer(mode, event) {
    drawerTrigger.current = event.currentTarget
    setDrawerMode(mode)
  }

  function closeDrawer() {
    if (!drawerMode) return
    const dialog = drawer.current
    if (dialog?.open) {
      if (dialog.close) dialog.close()
      else dialog.removeAttribute('open')
    }
    setDrawerMode(null)
    drawerTrigger.current?.focus()
  }

  function openConversation(id) {
    if (drawerOpen) closeDrawer()
    navigate(id ? '/chat/' + id : '/chat')
  }

  function newChat() {
    setQuestion('')
    setGeminiConsent(false)
    setExpanded(false)
    setEvidenceOpen(false)
    setPreview(null)
    setCitations([])
    openConversation()
  }

  function openArchive(event) {
    const account = event.currentTarget.closest('details')
    if (!drawerOpen) drawerTrigger.current = account?.querySelector('summary')
    if (account) account.open = false
    setDrawerMode('archive')
  }

  const chats = archiveOnly => persistent && <ConversationList selected={conversationId} revision={conversationRevision}
    archiveOnly={archiveOnly} showNavigation={false}
    disabled={busy || loadingHistory || savingChat || offline} open={openConversation}
    create={newChat}
    change={(id, changes) => conversationAction(() => request('/api/conversations/' + id, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(changes),
    }))}
    remove={id => {
      if (drawerOpen) closeDrawer()
      setConfirmation({
        title: 'Delete conversation?', description: 'This also deletes the messages in the conversation.',
        action: 'Delete conversation', run: () => conversationAction(async () => {
          await request('/api/conversations/' + id, { method: 'DELETE' })
          if (id === conversationId) navigate('/chat')
        }),
      })
    }} />
  const library = <DocumentSidebar documents={documents} selected={availableSelection} upload={upload} uploadState={uploadState} compact={persistent && chatView} loading={status === 'Connecting…'} remove={doc => setConfirmation({
            title: 'Remove PDF?', description: doc.name + ' will be removed from your library and excluded from future searches.',
            action: 'Remove PDF', run: () => remove(doc),
          })}
          showMetadata={view === 'documents'} requireDeclaration={restricted}
          preview={doc => openPage({ document_id: doc.id, document_name: doc.name, page: 1 })}
          toggle={id => setSelected(ids => ids.includes(id) ? ids.filter(item => item !== id) : [...ids, id])}
          selectAll={checked => setSelected(checked ? documents.map(doc => doc.id) : [])} />

  const sidebar = <aside className="conversation-sidebar" aria-label="Chat sidebar">
    <div className="sidebar-brand">{navigation?.brand}
      <button className="icon-button" type="button" aria-label={tablet ? 'Close sidebar' : 'Collapse sidebar'}
        title={tablet ? 'Close sidebar' : 'Collapse sidebar'}
        onClick={tablet ? closeDrawer : () => setNavigationOpen(false)}><PanelLeft size={19} /></button>
    </div>
    <div className="workspace-history">{chats(false)}</div>
    {navigation && <div className="workspace-account">{navigation.account(closeDrawer, openArchive)}</div>}
  </aside>

  function resizeHandle() {
    return <div className="evidence-resize panel-resize" role="separator" aria-label="Resize evidence panel"
      aria-controls="workspace-evidence" aria-orientation="vertical" aria-valuemin={30} aria-valuemax={56}
      aria-valuenow={evidenceWidth} tabIndex={0} onPointerDown={startResize} onPointerMove={moveResize}
      onLostPointerCapture={() => { drag.current = null }} onPointerUp={() => { drag.current = null }}
      onPointerCancel={() => { drag.current = null }} onKeyDown={event => {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
        event.preventDefault()
        resizeEvidence({ ArrowLeft: evidenceWidth + 2, ArrowRight: evidenceWidth - 2, Home: 30, End: 56 }[event.key])
      }} />
  }

  const renderChat = () => <ChatPanel turns={turns} question={question} setQuestion={setQuestion} busy={busy || loadingHistory}
    selectedCount={availableSelection.length} selectedDocuments={attached}
    attach={persistent ? event => openDrawer('documents', event) : undefined} unselect={id => setSelected(ids => ids.filter(item => item !== id))}
    uploadState={uploadState} offline={offline} loadingHistory={loadingHistory}
    compact={persistent} geminiConsent={persistent || restricted ? geminiConsent : undefined} setGeminiConsent={setGeminiConsent}
    progress={progress} pendingAnswer={pendingAnswer}
    cancel={persistent && busy ? () => {
      generation.current?.abort()
      setGeminiConsent(false)
      notify('Generation stopped.')
    } : undefined}
    exportConversation={conversationId ? exportConversation : undefined} searchKeyword={searchKeyword}
    ask={() => ask()} regenerate={() => ask(true)} clear={() => {
      if (!persistent || !conversationId) { clear(); return }
      setConfirmation({ title: 'Clear chat?', description: 'The conversation stays in your history. Its messages will be deleted.',
        action: 'Clear messages', run: clear })
    }} showSources={showSources} notify={notify} documents={documents} openPage={openPage} preview={preview} />

  return (
    <div className={persistent ? 'workspace-frame' : 'app'} data-theme={persistent ? undefined : theme}>
      {!persistent && <header className="topbar">
        <div className="topbar-inner">
          <div className="brand"><span className="brand-mark"><BrandMark /></span> {PRODUCT_NAME}</div>
          <div className="flex items-center gap-3">
            <span className="status" role="status">{status === 'API connected' && <CircleCheck size={15} />}{status}</span>
            <button type="button" className="icon-button" aria-label={`Use ${theme === 'light' ? 'dark' : 'light'} mode`} onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}>
              {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
            </button>
          </div>
        </div>
      </header>}
      <main ref={grid} className={persistent ? 'conversation-layout' : 'workspace'} data-view={view}
        data-navigation={persistent && !tablet && navigationOpen} data-evidence={readerInPanel}
        style={{ '--evidence-width': evidenceWidth + '%' }}>
        {persistent && !tablet && <div id="workspace-navigation" className="sidebar-slot" hidden={!navigationOpen}>{sidebar}</div>}
        {persistent && (tablet || drawerOpen) && <dialog ref={drawer} className="workspace-drawer"
          data-drawer={drawerMode} aria-label={drawerMode === 'documents' ? 'Attach documents' : drawerMode === 'archive' ? 'Archived conversations' : 'Workspace navigation'}
          onCancel={event => { event.preventDefault(); closeDrawer() }}
          onClick={event => { if (event.target === event.currentTarget) closeDrawer() }}>
          {drawerMode === 'documents' ? <div className="drawer-content" id="workspace-library">
            <header className="drawer-heading"><h2>Attach documents</h2><button type="button" className="icon-button"
              aria-label="Close documents" onClick={closeDrawer}><X size={19} /></button></header>
            {library}
            <div className="drawer-actions">
              <a href="/documents" className="button secondary" onClick={event => {
                if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
                event.preventDefault()
                closeDrawer()
                navigate('/documents')
              }}>Manage documents</a>
              <button type="button" className="button primary" onClick={closeDrawer}>Done</button>
            </div>
          </div> : drawerMode === 'archive' ? <div className="drawer-content">
            <header className="drawer-heading"><h2>Archived conversations</h2>
              <button type="button" className="icon-button" aria-label="Close archive" onClick={closeDrawer}><X size={19} /></button>
            </header>
            <div className="archive-history">{chats(true)}</div>
          </div> : tablet ? <div id="workspace-navigation">{sidebar}</div> : null}
        </dialog>}
        {!persistent && <div className="workspace-library" id="workspace-library">{library}</div>}
        <div className={persistent ? 'route-column' : 'workspace-center'}>
          {persistent && <header className="route-bar">
            {(tablet || !navigationOpen) && <>
              <button type="button" className="icon-button" aria-label="Open workspace sidebar" title="Open sidebar"
                aria-controls="workspace-navigation" aria-expanded={tablet ? drawerMode === 'chats' : navigationOpen}
                onClick={event => tablet ? openDrawer('chats', event) : setNavigationOpen(true)}><PanelLeft size={19} /></button>
              <button type="button" className="icon-button" aria-label="New chat" title="New chat"
                disabled={busy || loadingHistory || offline} onClick={newChat}><Plus size={20} /></button>
            </>}
            {chatView ? <h1 className="route-brand">DocVertex Assistant</h1> : <span className="route-brand">{routeName || PRODUCT_NAME}</span>}
            {documentRoute && !showEvidence && (readerDocuments.length > 0 || citations.some(item => documents.some(doc => doc.id === item.document_id))) &&
              <button ref={readerTrigger} className="button secondary evidence-toggle" type="button"
                aria-controls="workspace-evidence" onClick={viewPdf}><PanelRight size={16} /> View PDF</button>}
          </header>}
          {documentRoute && status === 'API unavailable' && !offline && <div className="workspace-error">
            <p className="inline-error" role="alert">The workspace could not load your library.</p>
            <button type="button" className="button secondary" onClick={() => setLoadAttempt(attempt => attempt + 1)}>Retry library</button>
          </div>}
          {documentsView ? <div className="documents-page">
            <div className="page-heading"><h1>Documents</h1><p className="muted">Manage your PDFs and search for passages by meaning.</p></div>
            {library}
            <ContentSearch selected={availableSelection} showSources={showSources} documents={documents} openPage={openPage} preview={preview} />
          </div> : chatView ? renderChat() : <div className="route-scroll">{children}</div>}
        </div>
        {documentRoute && <div className="workspace-evidence" id="workspace-evidence" hidden={!readerInPanel && !expanded}>
          {persistent && readerInPanel && resizeHandle()}
          <EvidencePanel citations={citations} preview={preview} selectPreview={setPreview} documents={documents}
            protectedPreview={persistent} collapsed={!readerInPanel} expanded={expanded} setExpanded={value => {
              if (persistent && tablet && !value) closeEvidence()
              else setExpanded(value)
            }} closeReader={persistent ? closeEvidence : undefined}
            readerDocuments={readerDocuments} selectDocument={selectReaderDocument}
            openPage={openPage} showPassage={chatView} />
        </div>}
      </main>
      {confirmation && <ConfirmDialog {...confirmation} cancel={() => setConfirmation(null)} confirm={() => {
        setConfirmation(null)
        confirmation.run()
      }} />}
      {toast && <div className={`toast ${toast.error ? 'error' : ''}`} role={toast.error ? 'alert' : 'status'}>
        <span>{toast.message}</span><button type="button" className="icon-button" aria-label="Dismiss notification" onClick={() => setToast(null)}><X size={16} /></button>
      </div>}
    </div>
  )
}
