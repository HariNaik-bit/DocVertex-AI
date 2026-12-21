
import { ArrowDown, ArrowRight, ArrowUpRight, BookOpen, Check, ChevronDown, FileText, Fingerprint, Search, ScanLine, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { PRODUCT_NAME, SLOGAN } from '../brand'
import { BrandMark } from '../components/DocumentArt'
import { Link } from './Account'

const repository = 'https://github.com/HariNaik-bit/DocVertex-AI'
const examples = [
  {
    label: 'Ask', icon: BookOpen, query: 'What happens to rainfall in the park?',
    title: 'A landscape that holds water',
    answer: 'Rain gardens slow runoff and give rainwater time to soak into the soil.',
    document: 'Field notes.pdf', page: 3, chapter: '02 / Water systems',
    passage: 'Rain gardens slow runoff and give rainwater time to soak into the soil.',
  },
  {
    label: 'Search', icon: Search, query: 'Find passages about shaded trails',
    title: 'One matching passage',
    answer: 'The north trail follows the tree canopy and stays shaded through the afternoon.',
    document: 'Trail survey.pdf', page: 2, chapter: '01 / North trail',
    passage: 'The north trail follows the tree canopy and stays shaded through the afternoon.',
  },
  {
    label: 'OCR', icon: ScanLine, query: 'Read the scanned field log',
    title: 'Text extracted from a scan',
    answer: 'The west gate closes at dusk during the nesting season.',
    document: 'Scanned field log.pdf', page: 1, chapter: '03 / Access notes',
    passage: 'The west gate closes at dusk during the nesting season.',
  },
]

function Landscape({ scan }) {
  return <svg className="landscape" viewBox="0 0 360 142" aria-hidden="true">
    <rect width="360" height="142" fill={scan ? '#d6e0dc' : '#cdf0e7'} />
    <circle cx="273" cy="39" r="21" fill={scan ? '#aebcb7' : '#83dac9'} />
    <path d="M0 103 66 60l31 18 36-33 49 43 45-17 55 24 78-34v81H0z" fill={scan ? '#80958d' : '#54a99e'} />
    <path d="m0 115 58-17 49 11 48-19 72 23 47-14 86 12v31H0z" fill={scan ? '#526d66' : '#216e6d'} />
    <path d="M202 90c-40 21 29 15 12 29-7 5-33 10-46 23h93c-18-9-9-17 0-24 16-14-57-10-43-28" fill="#adf4da" />
    <path d="M14 12v17m0-17h17m315 0h-17m17 0v17M14 130v-17m0 17h17m315 0v-17m0 17h-17" fill="none" stroke="#f0fff8" strokeWidth="2" />
    {scan && <path d="M12 64H348" stroke="#e3fff0" strokeWidth="3" strokeDasharray="7 4" />}
  </svg>
}

function Demo() {
  const [mode, setMode] = useState(0)
  const [highlight, setHighlight] = useState(true)
  const sample = examples[mode]
  return <section className="product-demo" id="product-demo" aria-label="Interactive product demo">
    <header className="demo-toolbar">
      <div className="demo-window" aria-hidden="true"><i /><i /><i /></div>
      <span>Field research workspace</span><small>Synthetic demo</small>
    </header>
    <div className="demo-modes" role="group" aria-label="Demo mode">
      {examples.map(({ label, icon: Icon }, index) => <button key={label} type="button" aria-pressed={mode === index}
        onClick={() => { setMode(index); setHighlight(true) }}><Icon size={15} /> {label}</button>)}
    </div>
    <div className="demo-split" aria-live="polite">
      <div className="demo-answer">
        <div className="demo-query"><Search size={15} /><span>{sample.query}</span></div>
        <div className="demo-response">
          <div className="small-label"><span className="brand-mark mini"><BrandMark /></span> {mode === 0 ? PRODUCT_NAME : mode === 1 ? 'Semantic search' : 'Document processing'}</div>
          <strong>{sample.title}</strong><p>{sample.answer}</p>
          <button className="demo-citation" type="button" aria-pressed={highlight} onClick={() => setHighlight(!highlight)}>
            <FileText size={16} /><span>{sample.document}<small>Page {sample.page} · {highlight ? 'Hide highlight' : 'Show highlight'}</small></span>
            <ArrowUpRight size={15} />
          </button>
        </div>
      </div>
      <div className="demo-document">
        <div className="demo-paper">
          <div className="demo-paper-meta"><span>{sample.chapter}</span><span>p. {sample.page}</span></div>
          <Landscape scan={mode === 2} />
          <div className="demo-paper-lines" aria-hidden="true"><i /><i /></div>
          <p>{highlight ? <mark>{sample.passage}</mark> : sample.passage}</p>
          <div className="demo-paper-lines" aria-hidden="true"><i /><i /><i /></div>
        </div>
      </div>
    </div>
  </section>
}

const workflows = [
  [ScanLine, 'Read scans and PDFs', 'OCR extracts legible text from scanned pages. Page numbers stay attached as the library indexes the text.'],
  [Search, 'Find the right passage', 'Search across PDFs by meaning, or narrow the search to the files you select.'],
  [BookOpen, 'Ask with evidence', 'Ask a follow-up, compare selected documents, or open a citation to verify the answer in context.'],
]
const questions = [
  ['Which files can I upload?', 'Upload text-based, scanned, or mixed PDFs, up to 10 MiB each. OCR quality depends on the scan. Use only nonsensitive files you have permission to use.'],
  ['Can I search without sending my question to Gemini?', 'Yes. Semantic search and private search return excerpts from indexed PDFs without asking Gemini to draft an answer.'],
  ['Where do answers come from?', PRODUCT_NAME + ' retrieves relevant passages from your selected PDFs before drafting an answer. Citations open the supporting pages so you can check them yourself.'],
  ['How do I get access?', 'The hosted developer demonstration is open to adults in India by invitation after operator review. Read the privacy and usage notice before registering.'],
]

export default function Landing({ navigate, user, openPrivacy, restricted }) {
  const entry = user ? '/dashboard' : '/register'
  const entryLabel = user ? 'Open workspace' : 'Create account'
  return <main id="main-content" className="product-page" tabIndex={-1}>
    <div className="hero-section">
      <div className="hero-copy">
        <p className="product-kicker"><span /> Document intelligence</p>
        <h1>Where documents<br /> <em>meet intelligence.</em></h1>
        <p>Search scanned and digital documents, ask questions in plain language, and jump straight to the page that supports each answer.</p>
        <div className="hero-actions">
          <Link to={entry} navigate={navigate} className="button primary">{entryLabel}<ArrowRight size={17} /></Link>
          <a href="#product-demo" className="button secondary">Try the demo <ArrowDown size={16} /></a>
        </div>
      </div>
      <Demo />
    </div>

    <section className="product-section capabilities" id="features" aria-labelledby="features-title">
      <div className="section-heading"><p className="product-kicker">Features</p><h2 id="features-title">From first scan to final citation</h2></div>
      <div className="capabilities-grid">{workflows.map(([Icon, title, description]) =>
        <article key={title}><span className="feature-icon"><Icon size={22} /></span><h3>{title}</h3><p>{description}</p></article>
      )}</div>
    </section>

    <section className="product-section process-section" id="how-it-works" aria-labelledby="process-title">
      <div className="section-heading"><p className="product-kicker">How it works</p><h2 id="process-title">Follow an answer back to its source</h2>
        <p>Retrieval-augmented generation (RAG) gives the AI evidence from your own PDFs to work with.</p>
      </div>
      <ol className="process-track">
        <li><span>01</span><strong>Index</strong><p>Extract the text from each page. OCR reads pages that are images.</p></li>
        <li><span>02</span><strong>Retrieve</strong><p>Find passages relevant to your question in the PDFs you selected.</p></li>
        <li><span>03</span><strong>Verify</strong><p>Open a citation and check the quoted passage on the original page.</p></li>
      </ol>
    </section>

    <section className="product-section privacy-section" id="privacy" aria-labelledby="privacy-title">
      <div className="section-heading"><p className="product-kicker"><ShieldCheck size={17} /> Privacy and access</p>
        <h2 id="privacy-title">Choose when to use Gemini</h2>
        <p>Use private search to read excerpts from your PDFs. When you opt in to an AI request, relevant excerpts, your question, and recent questions may be sent to Gemini.</p>
        {restricted && <button type="button" className="button secondary" onClick={openPrivacy}>Read privacy &amp; usage <ArrowUpRight size={15} /></button>}
        {!restricted && <a href="https://aistudio.google.com/docs/terms" target="_blank" rel="noreferrer" className="button secondary">Read Gemini API terms <ArrowUpRight size={15} /></a>}
      </div>
      <ul className="privacy-points">
        <li><Fingerprint size={22} /><div><strong>Private library</strong><p>Signed-in accounts can open their own documents, citations, and conversations.</p></div></li>
        <li><Check size={22} /><div><strong>Consent per request</strong><p>In the hosted demonstration, Gemini is opt-in. Google may use or review content that is sent.</p></div></li>
      </ul>
    </section>

    <section className="product-section faq-section" id="faq" aria-labelledby="faq-title">
      <div className="section-heading"><p className="product-kicker">FAQ</p><h2 id="faq-title">Common questions</h2></div>
      <div className="faq-list">{questions.map(([question, answer]) =>
        <details key={question}><summary>{question}<ChevronDown size={17} /></summary><p>{answer}</p></details>
      )}</div>
    </section>
    <section className="product-section closing-section"><div><h2>{SLOGAN}</h2></div>
      <Link to={entry} navigate={navigate} className="button primary">{entryLabel}<ArrowRight size={17} /></Link></section>
    <footer className="product-footer">
      <Link to="/" navigate={navigate} className="brand"><span className="brand-mark"><BrandMark /></span>{PRODUCT_NAME}</Link>
      <nav aria-label="Footer"><a href="#features">Features</a><a href="#privacy">Privacy</a><a href="#faq">FAQ</a>
        <a href={repository} target="_blank" rel="noreferrer">GitHub <ArrowUpRight size={13} /></a></nav>
    </footer>
  </main>
}
