import { useEffect, useRef, useState } from 'react'
import { CircleCheck, FilePlus2, Moon, PanelLeft, PanelRight, Sun, X } from 'lucide-react'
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
import '../knowledge-workspace.css'

export default function Workspace({ persistent = false, view = 'chat', path = '/chat', navigate, navigation }) {
  const restricted = useRelease()
  const [geminiConsent, setGeminiConsent] = useState(false)
  const [documents, setDocuments] = useState([])
  const [selected, setSelected] = useState([])
  const [uploadState, setUploadState] = useState(null)
  const [turns, setTurns] = useState([])
  const [toolOptions, setToolOptions] = useState({})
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
  const [libraryOpen, setLibraryOpen] = useState(null)
  const [evidenceOpen, setEvidenceOpen] = useState(null)
  const [navigationOpen, setNavigationOpen] = useState(true)
  const [drawerMode, setDrawerMode] = useState(null)
  const [conversationRevision, setConversationRevision] = useState(0)
  const [savingChat, setSavingChat] = useState(false)
  const [offline, setOffline] = useState(() => navigator.onLine === false)
  const chatSearch = useRef(null)
  const focusChatSearch = useRef(false)
  const drawer = useRef(null)
  const drawerTrigger = useRef(null)
  const chatSidebar = persistent && view === 'chat'
  const [tablet, setTablet] = useState(() => window.matchMedia?.('(max-width: 1120px)').matches ?? false)
  const [mobile, setMobile] = useState(() => window.matchMedia?.('(max-width: 740px)').matches ?? false)
  const [evidenceWidth, setEvidenceWidth] = useState(40)
  const [knowledgeWidth, setKnowledgeWidth] = useState(320)
  const grid = useRef(null)
  const drag = useRef(null)
  const showLibrary = libraryOpen ?? (!tablet || view === 'documents')
  const showEvidence = evidenceOpen ?? (!mobile && !chatSidebar)
  const drawerOpen = chatSidebar && tablet && Boolean(drawerMode)
  const readerInPanel = showEvidence && (!chatSidebar || !tablet)
  const showKnowledge = chatSidebar && !tablet && showLibrary && !readerInPanel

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
    if (!chatSidebar) return
    function shortcut(event) {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'k') return
      if (document.querySelector('dialog[open]') && !drawer.current?.open) return
      event.preventDefault()
      focusChatSearch.current = true
      if (tablet) {
        if (!drawer.current?.open) drawerTrigger.current = document.activeElement
        setDrawerMode('chats')
      } else {
        setNavigationOpen(true)
        if (chatSearch.current && navigationOpen) {
          chatSearch.current.focus()
          focusChatSearch.current = false
        }
      }
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [chatSidebar, tablet, navigationOpen])

  useEffect(() => {
    if (!drawerOpen || !drawer.current) return
    const dialog = drawer.current
    if (!dialog.open) dialog.showModal?.()
    return () => { if (dialog.open) dialog.close?.() }
  }, [drawerOpen])

  useEffect(() => {
    const canFocus = tablet ? drawerOpen && drawerMode === 'chats' : navigationOpen
    if (canFocus && focusChatSearch.current && chatSearch.current) {
      chatSearch.current.focus()
      focusChatSearch.current = false
    }
  }, [drawerOpen, drawerMode, navigationOpen, tablet])

  useEffect(() => {
    const tabletQuery = window.matchMedia?.('(max-width: 1120px)')
    const mobileQuery = window.matchMedia?.('(max-width: 740px)')
    const synchronize = () => {
      setTablet(tabletQuery?.matches ?? false)
      setMobile(mobileQuery?.matches ?? false)
    }
    tabletQuery?.addEventListener?.('change', synchronize)
    mobileQuery?.addEventListener?.('change', synchronize)
    return () => {
      tabletQuery?.removeEventListener?.('change', synchronize)
      mobileQuery?.removeEventListener?.('change', synchronize)
    }
  }, [])
  const [confirmation, setConfirmation] = useState(null)
  const [loadAttempt, setLoadAttempt] = useState(0)
  const [toast, setToast] = useState(null)
  const [status, setStatus] = useState('Connecting…')
  const [theme, setTheme] = useState(() => localStorage.getItem('askmydocs-theme') ?? 'light')
  const [loadingHistory, setLoadingHistory] = useState(false)
  const conversationId = persistent && view === 'chat' ? path.split('/')[2] : null
  const documentId = persistent && view === 'documents' ? path.split('/')[2] : null
  const availableSelection = selected.filter(id => documents.some(doc => doc.id === id))

  useEffect(() => {
    const controller = new AbortController()
    const options = { signal: controller.signal }
    Promise.all([request('/health', options), request('/api/documents', options)])
      .then(([, docs]) => {
        if (controller.signal.aborted) return
        setDocuments(docs)
        if (!selectionRestored.current) setSelected(docs.map(doc => doc.id))
        setStatus('API connected')
      })
      .catch(() => { if (!controller.signal.aborted) setStatus('API unavailable') })
    return () => controller.abort()
  }, [loadAttempt])

  useEffect(() => {
    if (!persistent || view !== 'chat') return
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
    }
  }, [documentId, documents])

  useEffect(() => {
    localStorage.setItem('askmydocs-theme', theme)
  }, [theme])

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
    if (chatSidebar) {
      if (!first) setEvidenceOpen(false)
      else if (reveal) {
        setEvidenceOpen(true)
        if (tablet) setExpanded(true)
      }
    } else if (!mobile && sources.length) setEvidenceOpen(true)
  }

  function openPage(source, sources = citations) {
    if (drawerOpen) closeDrawer()
    setCitations(sources)
    setPreview({ ...source, navigation: source.excerpt ? 'matches' : 'all' })
    setEvidenceOpen(true)
    if (chatSidebar ? tablet : mobile) setExpanded(true)
  }

  function toggleEvidence() {
    if (showEvidence) {
      setExpanded(false)
      setEvidenceOpen(false)
      return
    }
    const source = citations.find(item => documents.some(doc => doc.id === item.document_id))
    if (!preview && source) setPreview({ ...source, navigation: 'matches' })
    if ((chatSidebar ? tablet : mobile) && (preview || source)) setExpanded(true)
    setEvidenceOpen(true)
  }

  const resizeKnowledge = width => setKnowledgeWidth(Math.max(264, Math.min(440, width)))
  const resizeEvidence = value => setEvidenceWidth(Math.max(30, Math.min(56, value)))

  function startResize(event) {
    const width = grid.current?.clientWidth
    if (!width || event.button !== 0) return
    event.currentTarget.setPointerCapture?.(event.pointerId)
    drag.current = { pointer: event.pointerId, x: event.clientX, width,
      initial: chatSidebar ? knowledgeWidth : evidenceWidth }
  }

  function moveResize(event) {
    if (drag.current?.pointer !== event.pointerId) return
    const { x, width, initial } = drag.current
    if (chatSidebar) resizeKnowledge(initial + event.clientX - x)
    else resizeEvidence(Math.round(initial + (x - event.clientX) / width * 100))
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
        ...(restricted ? { gemini_consent: geminiConsent } : {}),
        ...(persistent ? { ...(regenerate ? (turns.at(-1)?.options || {}) : toolOptions),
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
      setTurns([...prior, { ...result, question: userQuestion, documentIds, options: regenerate ? turns.at(-1)?.options : toolOptions }])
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

  function toggleSidebar(mode, event) {
    if (!tablet) {
      if (mode === 'chats') setNavigationOpen(!navigationOpen)
      else {
        setLibraryOpen(!showKnowledge || !event.currentTarget.closest('.workspace-layout-tools'))
        setEvidenceOpen(false)
      }
      return
    }
    drawerTrigger.current = event.currentTarget
    setDrawerMode(mode)
  }

  function closeDrawer() {
    if (drawer.current?.open) drawer.current.close()
    setDrawerMode(null)
    drawerTrigger.current?.focus()
  }

  function openConversation(id) {
    if (drawerOpen) closeDrawer()
    navigate('/chat/' + id)
  }

  const chats = chatSidebar && <ConversationList selected={conversationId} revision={conversationRevision} searchRef={chatSearch}
    disabled={busy || loadingHistory || savingChat || offline} open={openConversation}
    create={() => conversationAction(async () => {
      const created = await request('/api/conversations', { method: 'POST' })
      openConversation(created.id)
    })}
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
  const library = <DocumentSidebar documents={documents} selected={availableSelection} upload={upload} uploadState={uploadState} compact={chatSidebar} loading={status === 'Connecting…'} remove={doc => setConfirmation({
            title: 'Remove PDF?', description: doc.name + ' will be removed from your library and excluded from future searches.',
            action: 'Remove PDF', run: () => remove(doc),
          })}
          showMetadata={view === 'documents'} requireDeclaration={restricted}
          preview={doc => openPage({ document_id: doc.id, document_name: doc.name, page: 1 })}
          toggle={id => setSelected(ids => ids.includes(id) ? ids.filter(item => item !== id) : [...ids, id])}
          selectAll={checked => setSelected(checked ? documents.map(doc => doc.id) : [])} />

  const sidebar = <div className="workspace-navigation">
    {navigation?.brand}
    {navigation && <nav aria-label="Workspace navigation">{navigation.links}</nav>}
    <div className="workspace-history">{chats}</div>
    {navigation && <div className="workspace-account">{navigation.account}</div>}
  </div>

  function resizeHandle(evidence = false) {
    const label = evidence ? 'evidence' : 'knowledge'
    const min = chatSidebar ? 264 : 30
    const max = chatSidebar ? 440 : 56
    const current = chatSidebar ? knowledgeWidth : evidenceWidth
    return <div className="evidence-resize panel-resize" role="separator" aria-label={'Resize ' + label + ' panel'}
      aria-controls={evidence ? 'workspace-evidence' : 'workspace-library'} aria-orientation="vertical"
      aria-valuemin={min} aria-valuemax={max} aria-valuenow={current} tabIndex={0}
      onPointerDown={startResize} onPointerMove={moveResize}
      onLostPointerCapture={() => { drag.current = null }} onPointerUp={() => { drag.current = null }}
      onPointerCancel={() => { drag.current = null }} onKeyDown={event => {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
        event.preventDefault()
        if (chatSidebar) resizeKnowledge({ ArrowLeft: current - 16, ArrowRight: current + 16, Home: min, End: max }[event.key])
        else resizeEvidence({ ArrowLeft: current + 2, ArrowRight: current - 2, Home: min, End: max }[event.key])
      }} />
  }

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
      <main ref={grid} className="workspace" data-view={view} data-library={chatSidebar ? showKnowledge : showLibrary}
        data-evidence={readerInPanel} data-phase7={chatSidebar} data-navigation={chatSidebar && !tablet && navigationOpen}
        style={{ '--evidence-width': evidenceWidth + '%', '--knowledge-width': knowledgeWidth + 'px' }}>
        <div className="workspace-layout-tools">
          <h1>{view === 'documents' ? 'Documents' : 'Document chat'}</h1>
          <div className="actions" role="group" aria-label="Workspace panels">
          {chatSidebar && <button className="button secondary" type="button" aria-expanded={tablet ? drawerMode === 'chats' : navigationOpen} aria-controls="workspace-navigation"
            onClick={event => toggleSidebar('chats', event)}><PanelLeft size={16} /> Chats</button>}
          <button className="button secondary" type="button" aria-expanded={chatSidebar ? (tablet ? drawerMode === 'documents' : showKnowledge) : showLibrary} aria-controls="workspace-library"
            onClick={event => chatSidebar ? toggleSidebar('documents', event) : setLibraryOpen(!showLibrary)}><FilePlus2 size={16} /> Library</button>
          <button className="button secondary" type="button" aria-expanded={showEvidence} aria-controls="workspace-evidence"
            disabled={chatSidebar && tablet && !preview && !citations.length}
            onClick={toggleEvidence}><PanelRight size={16} /> Evidence</button>
          </div>
          {status === 'API unavailable' && !offline && <div className="workspace-error">
            <p className="inline-error" role="alert">The workspace could not load your library.</p>
            <button type="button" className="button secondary" onClick={() => {
              setStatus('Connecting…')
              setLoadAttempt(attempt => attempt + 1)
            }}>Retry library</button>
          </div>}
        </div>
        {chatSidebar && tablet ? (
          <dialog ref={drawer} className="chat-drawer" data-drawer={drawerMode} aria-label="Chat and document sidebar"
            onCancel={event => { event.preventDefault(); closeDrawer() }}
            onClick={event => { if (event.target === event.currentTarget) closeDrawer() }}>
            <div className="chat-drawer-frame">
              <div className="drawer-header"><strong>{drawerMode === 'documents' ? 'Knowledge Base' : 'Workspace'}</strong>
                <button type="button" className="icon-button" aria-label="Close sidebar" onClick={closeDrawer}><X size={19} /></button>
              </div>
              <div id="workspace-navigation" hidden={drawerMode !== 'chats'}>{sidebar}</div>
              <div id="workspace-library" hidden={drawerMode !== 'documents'}>{library}</div>
            </div>
          </dialog>
        ) : <>
          {chatSidebar && <div className="workspace-navigation-panel" id="workspace-navigation" hidden={!navigationOpen}>{sidebar}</div>}
          <div className="workspace-library" id="workspace-library" hidden={chatSidebar ? !showKnowledge : !showLibrary}>
            {chatSidebar && showKnowledge && resizeHandle()}{library}
          </div>
        </>}
        <div className="workspace-center">
        {view === 'documents' ? <ContentSearch selected={availableSelection} showSources={showSources}
          documents={documents} openPage={openPage} preview={preview} /> :
          <ChatPanel turns={turns} question={question} setQuestion={setQuestion} busy={busy || loadingHistory}
            selectedCount={availableSelection.length} selectedDocuments={documents.filter(doc => availableSelection.includes(doc.id))}
            attach={chatSidebar ? event => toggleSidebar('documents', event) : undefined} offline={offline}
            loadingHistory={loadingHistory} serviceStatus={chatSidebar ? (offline ? 'Offline' : status) : undefined}
            geminiConsent={restricted ? geminiConsent : undefined} setGeminiConsent={setGeminiConsent}
            options={persistent ? toolOptions : undefined} setOptions={setToolOptions} progress={progress} pendingAnswer={pendingAnswer}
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
            }} showSources={showSources} notify={notify}
            documents={documents} openPage={openPage} preview={preview} />}
        </div>
        <div className="workspace-evidence" id="workspace-evidence" hidden={!readerInPanel && !expanded}>
          {!tablet && readerInPanel && resizeHandle(true)}
          <EvidencePanel citations={citations} preview={preview} selectPreview={setPreview} documents={documents}
            protectedPreview={persistent} collapsed={!readerInPanel} expanded={expanded} setExpanded={value => {
              setExpanded(value)
              if ((chatSidebar ? tablet : mobile) && !value) setEvidenceOpen(false)
            }} openPage={openPage} showPassage={view === 'chat'} />
        </div>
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
