import { Archive, ArrowLeft, ChartNoAxesCombined, ChevronDown, Files, LayoutDashboard, LogOut, Settings2, ShieldCheck } from 'lucide-react'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { PRODUCT_NAME, TAGLINE } from './brand'
import { BrandMark } from './components/DocumentArt'
import { logout, observeSession, refreshSession } from './services/api'
import { AuthForm, Link, Settings, ThemeSelect } from './pages/Account'
import Landing from './pages/Landing'
import { ConsentBoundary, ReleaseNotice, useRelease } from './ReleaseAccess'
import './workspace.css'
import './account.css'

const Dashboard = lazy(() => import('./pages/Dashboard'))
const EvaluationResults = lazy(() => import('./components/EvaluationResults'))
const Workspace = lazy(() => import('./pages/Workspace'))
const themeKey = 'askmydocs-theme'
const systemTheme = '(prefers-color-scheme: dark)'
const routes = { '/chat': 'Chat', '/documents': 'Documents', '/dashboard': 'Dashboard', '/settings': 'Settings', '/evaluation': 'Evaluation' }

function activeRoute(path) {
  if (routes[path]) return path
  const [, group, id, extra] = path.split('/')
  if (id && extra === undefined && (group === 'chat' || group === 'documents')) return '/' + group
}

function useTheme() {
  const [preference, setPreference] = useState(() => {
    const saved = localStorage.getItem(themeKey)
    return saved === 'dark' || saved === 'light' ? saved : 'system'
  })
  const [systemDark, setSystemDark] = useState(() => window.matchMedia?.(systemTheme).matches ?? false)
  useEffect(() => {
    const query = window.matchMedia?.(systemTheme)
    const synchronize = () => setSystemDark(query?.matches ?? false)
    query?.addEventListener?.('change', synchronize)
    return () => query?.removeEventListener?.('change', synchronize)
  }, [])
  const theme = preference === 'system' ? (systemDark ? 'dark' : 'light') : preference
  useEffect(() => { localStorage.setItem(themeKey, preference) }, [preference])
  useEffect(() => {
    document.documentElement.dataset.colorScheme = theme
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#191919' : '#fafafa')
  }, [theme])
  return { theme, preference, setPreference }
}

function Brand({ navigate, user, className = '' }) {
  return <Link to={user ? '/chat' : '/'} navigate={navigate} className={'brand ' + className}>
    <span className="brand-mark"><BrandMark /></span>{PRODUCT_NAME}
  </Link>
}

function NotFound({ navigate, user }) {
  const Landmark = user ? 'div' : 'main'
  return <Landmark className="not-found">
    <p className="product-kicker">404 · Page unavailable</p>
    <h1>This page could not be found.</h1>
    <p className="muted">Check the address or return to {user ? 'your workspace' : 'the home page'}.</p>
    <Link to={user ? '/chat' : '/'} navigate={navigate} className="button primary"><ArrowLeft size={16} />{user ? 'Back to workspace' : 'Back to home'}</Link>
  </Landmark>
}

export default function App() {
  const restricted = useRelease()
  const noticeRef = useRef(null)
  const profileRef = useRef(null)
  const mainRef = useRef(null)
  const focusOnNavigation = useRef(false)
  const [path, setPath] = useState(window.location.pathname)
  const { theme, preference, setPreference } = useTheme()
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [menuError, setMenuError] = useState('')
  const publicRoute = ['/', '/login', '/register'].includes(path)
  const route = activeRoute(path)
  const privateShell = Boolean(user && !publicRoute)
  const landing = path === '/'

  useEffect(() => {
    let mounted = true
    const unsubscribe = observeSession(setUser)
    const updatePath = () => { setPath(window.location.pathname); setMenuError('') }
    window.addEventListener('popstate', updatePath)
    refreshSession().catch(() => {}).finally(() => { if (mounted) setLoading(false) })
    return () => { mounted = false; unsubscribe(); window.removeEventListener('popstate', updatePath) }
  }, [])

  useEffect(() => {
    const label = routes[route] ?? ({ '/login': 'Sign in', '/register': 'Create an account' }[path] || 'Page unavailable')
    document.title = landing ? PRODUCT_NAME + ' — ' + TAGLINE : label + ' · ' + PRODUCT_NAME
    if (focusOnNavigation.current) {
      focusOnNavigation.current = false
      if (window.scrollY) window.scrollTo(0, 0)
      const target = mainRef.current ?? document.getElementById('main-content')
      target?.focus({ preventScroll: true })
    }
  }, [path, landing, route])

  useEffect(() => {
    function dismiss(event) {
      const menu = profileRef.current
      if (menu?.open && (event.key === 'Escape' || (event.type === 'pointerdown' && !menu.contains(event.target)))) {
        if (event.key === 'Escape' && menu.contains(event.target)) event.preventDefault()
        menu.open = false
        if (event.key === 'Escape' && menu.contains(event.target)) menu.querySelector('summary')?.focus()
      }
    }
    document.addEventListener('pointerdown', dismiss)
    document.addEventListener('keydown', dismiss)
    return () => { document.removeEventListener('pointerdown', dismiss); document.removeEventListener('keydown', dismiss) }
  }, [])

  useEffect(() => {
    const viewport = window.visualViewport
    if (!privateShell || !viewport) return
    const resize = () => {
      const height = viewport.scale === 1 ? Math.round(viewport.height) + 'px' : ''
      document.documentElement.style.setProperty('--app-height', height)
    }
    resize()
    viewport.addEventListener('resize', resize)
    return () => {
      viewport.removeEventListener('resize', resize)
      document.documentElement.style.removeProperty('--app-height')
    }
  }, [privateShell])

  function navigate(to) {
    if (to !== path || window.location.hash) window.history.pushState({}, '', to)
    if (to !== path) focusOnNavigation.current = true
    setPath(to)
    setMenuError('')
    if (profileRef.current) profileRef.current.open = false
  }

  function openPrivacy() {
    const notice = noticeRef.current
    if (!notice) return
    if (profileRef.current) profileRef.current.open = false
    notice.open = true
    notice.querySelector('summary')?.focus()
  }

  const themeSelect = <ThemeSelect value={preference} change={setPreference} />
  const accountMenu = (closeDrawer, openArchive) => user && <details ref={profileRef} className="profile-menu">
    <summary title="Account menu">
      <span className="profile-avatar" aria-hidden="true">{user.full_name.split(/\s+/).filter(Boolean).slice(0, 2).map(word => word[0]).join('').toUpperCase()}</span>
      <span className="profile-name">{user.full_name}</span><ChevronDown size={14} aria-hidden="true" />
    </summary>
    <div className="panel profile-options">
      <p className="muted">{user.email}</p>
      <nav aria-label="Account shortcuts">
        <Link to="/documents" navigate={navigate} aria-current={route === '/documents' ? 'page' : undefined}><Files size={16} /> Documents</Link>
        <button type="button" onClick={openArchive}><Archive size={16} /> Archived conversations</button>
      </nav>
      <Link to="/settings" navigate={navigate}><Settings2 size={16} /> Settings</Link>
      <Link to="/dashboard" navigate={navigate}><LayoutDashboard size={16} /> Dashboard</Link>
      <Link to="/evaluation" navigate={navigate}><ChartNoAxesCombined size={16} /> Evaluation</Link>
      {themeSelect}
      {restricted && <button type="button" onClick={() => { closeDrawer(); openPrivacy() }}><ShieldCheck size={16} /> Privacy &amp; usage</button>}
      <button type="button" onClick={async () => {
        try { await logout(); navigate('/login') }
        catch (error) { setMenuError(error.message) }
      }}><LogOut size={16} /> Sign out</button>
    </div>
  </details>

  let content
  if (landing) content = <Landing navigate={navigate} user={user} restricted={restricted} openPrivacy={openPrivacy} />
  else if (loading) content = <main className="account-page"><div className="loading" role="status">Checking your {PRODUCT_NAME} session…<div /><div /></div></main>
  else if (!route && !publicRoute && !user) content = <NotFound navigate={navigate} />
  else if (!user || publicRoute) content = <AuthForm key={path} register={path === '/register'} navigate={navigate}
    destination={route ? path : '/chat'} protectedRoute={Boolean(route)} />
  else {
    const secondary = route === '/dashboard' ? <Dashboard navigate={navigate} />
      : route === '/settings' ? <Settings user={user} setUser={setUser} theme={preference} setTheme={setPreference}
        navigate={navigate} openPrivacy={restricted ? openPrivacy : undefined} />
      : route === '/evaluation' ? <div className="dashboard-page evaluation-page">
        <header className="page-heading"><h1>Evaluation</h1><p className="muted">Recorded answer, citation and retrieval results on synthetic PDFs.</p></header>
        <EvaluationResults />
      </div> : !route ? <NotFound navigate={navigate} user={user} /> : null
    const view = route === '/chat' ? 'chat' : route === '/documents' ? 'documents' : 'secondary'
    content = <ConsentBoundary user={user}><Suspense fallback={
      <div className="loading route-loading" role="status">Opening workspace…<div /><div /></div>
    }>
      <Workspace key={user.id} persistent view={view} path={path} navigate={navigate} routeName={routes[route]}
        navigation={{
          brand: <Brand navigate={navigate} user={user} />,
          account: accountMenu,
        }}>{secondary}</Workspace>
    </Suspense></ConsentBoundary>
  }

  return <div className="app" data-theme={theme} data-page={landing ? 'landing' : privateShell ? 'workspace' : 'account'}>
    <a className="skip-link" href="#main-content">Skip to content</a>
    {restricted && <ReleaseNotice noticeRef={noticeRef} />}
    {!privateShell && <header className="topbar site-header">
      <div className="topbar-inner">
        <Brand navigate={navigate} user={user} />
        {landing && <nav className="marketing-nav" aria-label="Product">
          <a href="#features">Features</a><a href="#how-it-works">How it works</a><a href="#privacy">Privacy</a><a href="#faq">FAQ</a>
        </nav>}
        <div className="actions header-actions">
          {themeSelect}
          {landing && !user && <Link to="/login" navigate={navigate} className="button secondary">Sign in</Link>}
          {landing && user && <Link to="/chat" navigate={navigate} className="button secondary">Workspace</Link>}
        </div>
      </div>
    </header>}
    {landing ? content : <div className="main-content" id="main-content" ref={mainRef} tabIndex={-1}>
      {menuError && <p className="shell-error inline-error" role="alert">{menuError}</p>}
      {content}
    </div>}
    {restricted && !landing && !privateShell && <footer className="release-footer">
      <button type="button" onClick={openPrivacy}>Privacy &amp; Usage</button>
    </footer>}
  </div>
}
