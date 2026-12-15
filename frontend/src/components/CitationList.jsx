import { ArrowUpRight, FileText } from 'lucide-react'

export function citationText(excerpt = '') {
  const heading = /^Section:\s*([^\r\n]+)\r?\n/.exec(excerpt)
  return heading ? { section: heading[1], text: excerpt.slice(heading[0].length) } : { text: excerpt }
}

export default function CitationList({ citations, openPage, documents, preview, compact = false }) {
  const selected = citations.findIndex(citation => preview?.document_id === citation.document_id
    && preview?.page === citation.page && (!preview.excerpt || preview.excerpt === citation.excerpt))
  return <ul className={compact ? 'citation-list compact-citations' : 'citation-list'}>
    {citations.map((citation, index) => {
      const { section, text } = citationText(citation.excerpt)
      const available = documents.some(doc => doc.id === citation.document_id)
      const active = index === selected
      return <li className="citation-result" key={`${citation.document_id}-${citation.page}-${index}`} data-active={active || undefined}>
        <div className="citation-heading">
          <div className="citation-file"><FileText size={17} aria-hidden="true" /><span>{citation.document_name}</span></div>
          <span className="page-chip">Page {citation.page}</span>
        </div>
        {section && <p className="citation-section">{section}</p>}
        <blockquote>{text}</blockquote>
        {available ? <button className="button text-button citation-open" type="button" onClick={() => openPage(citation)}
          aria-current={active ? 'true' : undefined}>Open page {citation.page}<ArrowUpRight size={15} aria-hidden="true" /></button>
          : <small className="muted">PDF removed from the library</small>}
      </li>
    })}
  </ul>
}
