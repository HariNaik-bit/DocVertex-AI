import { ChevronDown, ShieldCheck } from 'lucide-react'
import { createContext, useContext, useEffect, useState } from 'react'
import { PRODUCT_NAME } from './brand'
import { request } from './services/api'

const Policy = createContext(false)
export const useRelease = () => useContext(Policy)

const geminiTerms = 'https://aistudio.google.com/docs/terms'
const geminiDisclosure = 'If you opt in for a request, relevant excerpts, questions and recent questions may be sent to Gemini. Google may use free-tier inputs and responses to improve its products, and human reviewers may read them. Private storage controls access within ' + PRODUCT_NAME + '.'

function GeminiTermsLink() {
  return <a href={geminiTerms} target="_blank" rel="noreferrer">Read Gemini API terms</a>
}

export function ReleaseNotice({ noticeRef }) {
  return <aside className="release-notice" aria-label="Privacy and eligibility">
    <details className="release-notice-inner" id="privacy-usage" ref={noticeRef}>
      <summary className="release-notice-summary">
        <ShieldCheck size={17} aria-hidden="true" />
        <span className="release-notice-warning">{PRODUCT_NAME} · Developer demo for adults in India only. Use nonsensitive PDFs. Google may use or review content sent to Gemini.</span>
        <span className="release-notice-toggle">Privacy &amp; usage <ChevronDown size={15} aria-hidden="true" /></span>
      </summary>
      <div className="release-notice-copy">
        <h2>Adult developer demonstration in India</h2>
        <p>Use only nonsensitive demonstration PDFs you have permission to use. Never enter personal, confidential or sensitive information in documents, questions or chat history.</p>
        <p>{geminiDisclosure}</p>
        <p>Admission requires an operator review and an invitation. Your age declaration and IP location are limited checks. They cannot prove age or physical location, and a declaration or automated check cannot guarantee that content is safe to share.</p>
        <GeminiTermsLink />
      </div>
    </details>
  </aside>
}

export function Declarations() {
  return <fieldset className="release-declarations">
    <legend>Eligibility and consent</legend>
    <label className="field">Invitation
      <input name="invitation" type="password" required minLength={43} maxLength={128}
        autoComplete="off" aria-describedby="release-invitation-help" />
    </label>
    <p className="muted field-note" id="release-invitation-help">
      Paste the one-time token the {PRODUCT_NAME} operator sent you. It is valid for 24 hours and only works with the email address it was issued to.
    </p>
    <label className="release-declaration"><input type="checkbox" name="adult" required /><span>I am at least 18 years old.</span></label>
    <label className="release-declaration"><input type="checkbox" name="india" required /><span>I am accessing this developer demonstration from India.</span></label>
    <label className="release-declaration"><input type="checkbox" name="non_sensitive" required /><span>I will use only nonsensitive PDFs I have permission to use and exclude personal, sensitive and confidential information from questions.</span></label>
    <p className="muted field-note" id="release-gemini-disclosure">{geminiDisclosure} <GeminiTermsLink /></p>
    <label className="release-declaration"><input type="checkbox" name="consent" required aria-describedby="release-gemini-disclosure" /><span>I consent to Gemini receiving relevant excerpts and questions, including its disclosed free-tier data handling.</span></label>
  </fieldset>
}

export function declarationsPayload(form) {
  const data = Object.fromEntries(new FormData(form))
  for (const key of ['adult', 'india', 'non_sensitive', 'consent']) data[key] = data[key] === 'on'
  return data
}

export function ReleaseGate({ children }) {
  const [state, setState] = useState(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let live = true
    fetch('/api/release-policy', { cache: 'no-store' }).then(async response => {
      if (!response.ok) throw new Error()
      const policy = await response.json()
      if (typeof policy.restricted !== 'boolean') throw new Error()
      if (live) setState(policy.restricted)
    }).catch(() => { if (live) setFailed(true) })
    return () => { live = false }
  }, [])
  if (failed) return <main className="release-status"><p role="alert">The access policy could not be verified.</p>
    <button type="button" onClick={() => window.location.reload()}>Reload to retry</button></main>
  if (state === null) return <main className="release-status"><p role="status">Checking the {PRODUCT_NAME} access policy…</p></main>
  return <Policy.Provider value={state}>{children}</Policy.Provider>
}

export function ConsentBoundary({ children, user }) {
  const restricted = useRelease()
  const [accepted, setAccepted] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!restricted) return
    let live = true
    setAccepted(false)
    request('/api/release/consent').then(result => { if (live) setAccepted(result.accepted === true) })
      .catch(failure => { if (live) setError(failure.message) })
    return () => { live = false }
  }, [restricted, user.id])
  if (!restricted || accepted) return children
  async function submit(event) {
    event.preventDefault()
    if (busy) return
    const body = declarationsPayload(event.currentTarget)
    setBusy(true)
    setError('')
    try {
      const result = await request('/api/release/consent', {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'X-AskMyDocs-Session': '1' },
        body: JSON.stringify(body),
      })
      setAccepted(result.accepted === true)
    } catch (failure) { setError(failure.message) }
    finally { setBusy(false) }
  }
  return <main className="account-page"><form className="panel account-card" onSubmit={submit}>
    <h1>Demonstration access</h1><Declarations />
    {error && <p role="alert">{error}</p>}
    <button className="button primary" disabled={busy}>Accept and continue</button>
  </form></main>
}
