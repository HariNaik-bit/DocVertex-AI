import { ChevronLeft, ChevronRight, FileSearch, Maximize2, Minus, PanelLeft, Plus, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { PRODUCT_NAME } from '../brand'
import { requestBlob } from '../services/api'
import CitationList, { citationText } from './CitationList'

const CACHE_SIZE = 8

function clipExcerpt(source) {
  const excerpt = source?.excerpt ? citationText(source.excerpt).text.trim() : ''
  return excerpt.length <= 3000 ? excerpt : ''
}

function usePageImage(path, excerpt, authenticated, cache, attempt = 0) {
  const key = JSON.stringify([path, excerpt])
  const [result, setResult] = useState(null)
  useEffect(() => {
    if (!path || !authenticated) return
    const controller = new AbortController()
    let url
    const show = ({ blob, anchor }) => {
      if (controller.signal.aborted) return
      url = URL.createObjectURL(blob)
      setResult({ key, attempt, src: url, anchor })
    }
    if (cache.has(key)) {
      const cached = cache.get(key)
      cache.delete(key)
      cache.set(key, cached)
      show(cached)
    } else {
      let anchor
      const options = excerpt ? {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ excerpt }),
        readHeaders: headers => {
          const parts = headers.get('X-PDF-Evidence-Anchor')?.split(',') ?? []
          const point = parts.map(Number)
          if (parts.length === 2 && parts.every(Boolean) && point.every(value => Number.isFinite(value) && value >= 0 && value <= 1)) {
            anchor = point
          }
        },
      } : undefined
      requestBlob(excerpt ? path + '/evidence' : path, controller.signal, options).then(blob => {
        if (controller.signal.aborted) return
        const cached = { blob, anchor }
        cache.set(key, cached)
        if (cache.size > CACHE_SIZE) cache.delete(cache.keys().next().value)
        show(cached)
      }).catch(() => { if (!controller.signal.aborted) setResult({ key, attempt, error: true }) })
    }
    return () => {
      controller.abort()
      if (url) URL.revokeObjectURL(url)
    }
  }, [key, path, excerpt, authenticated, cache, attempt])
  return authenticated ? (result?.key === key && result?.attempt === attempt ? result : null) : path ? { src: path } : null
}

function Thumbnail({ page, documentId, excerpt, current, authenticated, cache, selected, onSelect }) {
  const image = usePageImage(selected ? '' : '/api/documents/' + documentId + '/pages/' + page,
    authenticated ? excerpt : '', authenticated, cache)
  const src = selected ? current?.src : image?.src
  return <button className="pdf-thumbnail" type="button" aria-label={'Show page ' + page}
    aria-current={selected ? 'page' : undefined} onClick={onSelect}>
    {src ? <img src={src} alt="" /> : <span className="thumbnail-placeholder" aria-hidden="true"><FileSearch size={19} /></span>}
    <span>Page {page}</span>
  </button>
}

export default function EvidencePanel({ citations, preview, selectPreview, documents, protectedPreview = false,
  collapsed = false, expanded = false, setExpanded, openPage, showPassage = true,
  readerDocuments = [], selectDocument, closeReader }) {
  const [mode, setMode] = useState('width')
  const [zoom, setZoom] = useState(100)
  const [thumbs, setThumbs] = useState(false)
  const [draft, setDraft] = useState(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [geometry, setGeometry] = useState(null)
  const [broken, setBroken] = useState(null)
  const [imageAttempt, setImageAttempt] = useState(0)
  const [cache] = useState(() => new Map())
  const viewport = useRef(null)
  const paper = useRef(null)
  const modal = useRef(null)
  const expandButton = useRef(null)
  const hadModal = useRef(false)
  const document = documents.find(doc => doc.id === preview?.document_id)
  const page = preview?.page
  const count = document?.page_count
  const matches = new Map()
  for (const citation of citations) {
    if (citation.document_id === preview?.document_id && Number.isInteger(citation.page)
      && citation.page > 0 && (!count || citation.page <= count) && !matches.has(citation.page)) {
      matches.set(citation.page, citation)
    }
  }
  const matchedPages = [...matches.keys()].sort((a, b) => a - b)
  const matchIndex = matchedPages.indexOf(page)
  const matchedMode = matchIndex !== -1 && (preview?.navigation ?? (preview?.excerpt ? 'matches' : 'all')) === 'matches'
  const previousPage = matchedMode ? matchedPages[matchIndex - 1] : page > 1 ? page - 1 : undefined
  const nextPage = matchedMode ? matchedPages[matchIndex + 1] : page < count ? page + 1 : undefined
  const active = !!preview && (!collapsed || expanded)
  const imagePath = active ? '/api/documents/' + preview.document_id + '/pages/' + page : ''
  const excerpt = active && protectedPreview ? clipExcerpt(preview) : ''
  const image = usePageImage(imagePath, excerpt, protectedPreview, cache, imageAttempt)

  function retryPage() {
    cache.delete(JSON.stringify([imagePath, excerpt]))
    setBroken(null)
    setImageAttempt(attempt => attempt + 1)
  }

  useEffect(() => {
    const dialog = modal.current
    if (expanded && active && dialog) {
      hadModal.current = true
      if (!dialog.open) {
        if (dialog.showModal) dialog.showModal()
        else dialog.setAttribute('open', '')
      }
    } else if (hadModal.current) {
      hadModal.current = false
      expandButton.current?.focus()
    }
  }, [expanded, active])

  useEffect(() => {
    const element = viewport.current
    if (!element) return
    const measure = () => setSize({ width: element.clientWidth, height: element.clientHeight })
    measure()
    if (!globalThis.ResizeObserver) return
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [active, expanded, thumbs])

  useEffect(() => {
    if (viewport.current) {
      viewport.current.scrollLeft = 0
      viewport.current.scrollTop = 0
    }
  }, [imagePath])

  useEffect(() => {
    if (!image?.anchor || geometry?.src !== image.src) return
    const frame = requestAnimationFrame(() => {
      const element = viewport.current
      const img = paper.current
      if (!element || !img?.naturalWidth) return
      const bounds = img.getBoundingClientRect()
      const windowBounds = element.getBoundingClientRect()
      const [x, y] = image.anchor
      element.scrollTop += bounds.top - windowBounds.top + y * bounds.height - 24
      const horizontal = bounds.left - windowBounds.left + x * bounds.width
      if (horizontal < 0 || horizontal > element.clientWidth - 24) {
        element.scrollLeft += horizontal - 24
      }
    })
    return () => cancelAnimationFrame(frame)
  }, [image, geometry, expanded])

  const key = (preview?.document_id ?? '') + ':' + page
  const ratio = geometry?.src === image?.src ? geometry?.ratio : null
  const fitWidth = Math.max(0, size.width - 24)
  const baseWidth = mode === 'page' && ratio ? Math.min(fitWidth, Math.max(0, size.height - 28) * ratio) : fitWidth
  const displayWidth = baseWidth ? baseWidth * (mode === 'custom' ? zoom / 100 : 1) : null

  function go(target) {
    if (!Number.isInteger(target) || target < 1 || (count && target > count) || target === page) return
    setDraft(null)
    const fallback = { document_id: preview.document_id, document_name: preview.document_name, page: target }
    selectPreview({ ...(matches.get(target) ?? fallback), navigation: matchedMode && matches.has(target) ? 'matches' : 'all' })
  }

  function navigationMode(navigation) {
    if (navigation === 'matches' && (matchIndex === -1 || !preview.excerpt)) {
      if (matchedPages.length) selectPreview({ ...matches.get(matchedPages[matchIndex] ?? matchedPages[0]), navigation })
    } else {
      selectPreview({ ...preview, navigation })
    }
  }

  function commitPage() {
    if (draft?.key === key) go(Number(draft.value))
    setDraft(null)
  }

  function adjust(amount) {
    const level = mode === 'custom' ? zoom : fitWidth && baseWidth ? Math.round(baseWidth / fitWidth * 100) : 100
    setMode('custom')
    setZoom(Math.min(250, Math.max(25, level + amount)))
  }

  function keydown(event) {
    if (event.altKey || event.ctrlKey || event.metaKey || /^(INPUT|SELECT|TEXTAREA)$/.test(event.target.tagName)) return
    const action = {
      ArrowLeft: () => go(previousPage), ArrowRight: () => go(nextPage),
      Home: () => go(matchedMode ? matchedPages[0] : 1),
      End: () => go(matchedMode ? matchedPages.at(-1) : count), '+': () => adjust(25), '-': () => adjust(-25),
    }[event.key]
    if (action) {
      event.preventDefault()
      action()
    }
  }

  const zoomLevel = mode === 'custom' ? zoom : mode === 'page' && baseWidth && fitWidth ? Math.round(baseWidth / fitWidth * 100) : 100
  const reader = active && <section className="pdf-reader" aria-label="PDF preview" onKeyDown={keydown}>
    <header className="pdf-heading">
      <div><span className="pdf-kicker">{expanded ? PRODUCT_NAME + " PDF preview" : "PDF preview"}</span><h2 title={document?.name ?? preview.document_name}>{document?.name ?? preview.document_name}</h2></div>
      <div className="pdf-actions">
        {!expanded && <button ref={expandButton} className="icon-button" type="button" aria-label="Expand reader"
          title="Expand reader" onClick={() => setExpanded(true)}><Maximize2 size={18} /></button>}
        {expanded ? <button className="icon-button" type="button" aria-label="Close expanded viewer" title="Close expanded viewer"
          onClick={() => setExpanded(false)}><X size={20} /></button> : closeReader &&
          <button className="icon-button" type="button" aria-label="Close PDF viewer" title="Close PDF viewer"
            onClick={closeReader}><X size={20} /></button>}
      </div>
    </header>
    {readerDocuments.length > 1 && <label className="reader-document">
      <span>PDF</span><select aria-label="PDF in reader" value={preview.document_id}
        onChange={event => selectDocument(event.target.value)}>
        {readerDocuments.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select>
    </label>}
    <div className="pdf-toolbar" aria-label="PDF controls">
      <div className="pdf-controls">
        {expanded && <button className="icon-button" type="button" aria-label="Page thumbnails" aria-pressed={thumbs}
          title="Page thumbnails" onClick={() => setThumbs(!thumbs)}><PanelLeft size={17} /></button>}
        <button className="icon-button" type="button" aria-label="Previous page" disabled={previousPage === undefined}
          onClick={() => go(previousPage)}><ChevronLeft size={19} /></button>
        <form className="pdf-page-form" onSubmit={event => {
          event.preventDefault()
          commitPage()
        }}>
          <span aria-hidden="true">Page</span>
          <input aria-label="Page number" inputMode="numeric" enterKeyHint="go" pattern="[0-9]*" maxLength={5}
            value={draft?.key === key ? draft.value : page}
            onChange={event => setDraft({ key, value: event.target.value })} onBlur={commitPage} />
          <span aria-label={count ? 'Total pages: ' + count : 'Total pages unavailable'}>/ {count ?? '–'}</span>
        </form>
        <button className="icon-button" type="button" aria-label="Next page" disabled={nextPage === undefined}
          onClick={() => go(nextPage)}><ChevronRight size={19} /></button>
      </div>
      <div className="pdf-controls">
        <button className="icon-button" type="button" aria-label="Zoom out" disabled={zoomLevel <= 25}
          onClick={() => adjust(-25)}><Minus size={17} /></button>
        <output aria-label="Zoom percentage">{zoomLevel}%</output>
        <button className="icon-button" type="button" aria-label="Zoom in" disabled={zoomLevel >= 250}
          onClick={() => adjust(25)}><Plus size={17} /></button>
        <button className="pdf-fit" type="button" aria-pressed={mode === 'width'} onClick={() => setMode('width')}>Fit width</button>
        <button className="pdf-fit" type="button" aria-pressed={mode === 'page'} onClick={() => setMode('page')}>Fit page</button>
      </div>
    </div>
    {!!matchedPages.length && <div className="pdf-matches" aria-label="Retrieved PDF pages">
      <div className="pdf-match-modes" role="group" aria-label="Page navigation mode">
        <button className="pdf-fit" type="button" aria-pressed={matchedMode} onClick={() => navigationMode('matches')}>Matched pages</button>
        <button className="pdf-fit" type="button" aria-pressed={!matchedMode} onClick={() => navigationMode('all')}>All pages</button>
        <span className="pdf-match-count" aria-live="polite">
          {matchIndex === -1 ? matchedPages.length + (matchedPages.length === 1 ? ' matched page' : ' matched pages')
            : 'Match ' + (matchIndex + 1) + ' of ' + matchedPages.length}
        </span>
      </div>
      <nav className="pdf-match-pages" aria-label="Matching page numbers">
        {matchedPages.map(number => <button className="page-chip" key={number} type="button"
          aria-label={'Open matched page ' + number} aria-current={number === page ? 'page' : undefined}
          onClick={() => selectPreview({ ...matches.get(number), navigation: matchedMode ? 'matches' : 'all' })}>{number}</button>)}
      </nav>
    </div>}
    <div className="pdf-reading-area" data-thumbnails={expanded && thumbs || undefined}>
      {expanded && thumbs && <nav className="pdf-thumbnails" aria-label="Nearby page thumbnails">
        {[previousPage, page, nextPage].filter(number => number !== undefined).map(number =>
          <Thumbnail key={number} page={number} documentId={preview.document_id} selected={number === page}
            excerpt={clipExcerpt(matches.get(number))} current={image} authenticated={protectedPreview} cache={cache}
            onSelect={() => go(number)} />)}
      </nav>}
      <div className="pdf-viewport" ref={viewport} tabIndex={0} aria-label="Scrollable PDF page">
        {image?.error || (image?.src && broken === image.src) ? <div className="pdf-message">
            <p role="alert">This page could not be opened.</p>
            {protectedPreview && <button className="button secondary" type="button" onClick={retryPage}>Retry page</button>}
          </div>
          : image?.src ? <img ref={paper} className="pdf-paper" src={image.src} alt={(document?.name ?? preview.document_name) + ', page ' + page}
            style={{ width: displayWidth ? displayWidth + 'px' : '100%' }} onError={() => setBroken(image.src)}
            onLoad={event => {
              const { naturalWidth, naturalHeight } = event.currentTarget
              if (naturalHeight) setGeometry({ src: image.src, ratio: naturalWidth / naturalHeight })
            }} /> : <p role="status" className="pdf-message">Loading page…</p>}
      </div>
    </div>
  </section>

  return <aside className="panel evidence" aria-label="Sources and PDF preview" hidden={collapsed && !expanded}>
    {expanded && active ? <dialog ref={modal} className="pdf-dialog" aria-label="Expanded PDF reader"
      onCancel={event => { event.preventDefault(); setExpanded(false) }}
      onKeyDown={event => { if (event.key === 'Escape') setExpanded(false) }}>{reader}</dialog> : reader}
    {!preview && <div className="panel-title"><FileSearch size={18} /><h2>Evidence</h2></div>}
    {!preview && !citations.length && <div className="evidence-empty"><h3>Open a PDF page</h3>
      <p>Choose a document or open a cited passage.</p></div>}
    {!preview && !!citations.length && <CitationList citations={citations} documents={documents} openPage={openPage} compact />}
    {showPassage && !!preview && citations.length > 1 && !expanded && <details className="evidence-citations"><summary>Other cited passages</summary><CitationList citations={citations} documents={documents} openPage={openPage} preview={preview} compact /></details>}
    {showPassage && preview?.excerpt && !expanded && <div className="pdf-selection"><span>Selected passage</span>
      <blockquote>{citationText(preview.excerpt).text}</blockquote></div>}
  </aside>
}