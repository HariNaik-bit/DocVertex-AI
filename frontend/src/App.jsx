
import { ArrowLeft, ChartNoAxesCombined, ChevronDown, Files, LayoutDashboard, LogOut, Menu, MessagesSquare, Moon, PanelLeftClose, PanelLeftOpen, Settings2, Sun, X } from 'lucide-react'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { PRODUCT_NAME, TAGLINE } from './brand'
import { BrandMark } from './components/DocumentArt'
import { logout, observeSession, refreshSession } from './services/api'
import { AuthForm, Link, Settings } from './pages/Account'
import Landing from './pages/Landing'
import { ConsentBoundary, ReleaseNotice, useRelease } from './ReleaseAccess'
import './workspace.css'
import './account.css'

const Dashboard = lazy(() => import('./pages/Dashboard'))
const EvaluationResults = lazy(() => import('./components/EvaluationResults'))
const Workspace = lazy(() => import('./pages/Workspace'))

const navigation = [
  { name: 'Dashboard', to: '/dashboard', icon: LayoutDashboard },
  { name: 'Documents', to: '/documents', icon: Files },
  { name: 'Chat', to: '/chat', icon: MessagesSquare },
  { name: 'Evaluation', to: '/evaluation', icon: ChartNoAxesCombined },
  { name: 'Settings', to: '/settings', icon: Settings2 },
]

function activeRoute(path) {
  return navigation.find(({ to }) => to === path
    || (['/chat', '/documents'].includes(to) && path.startsWith(to + '/') && path.split('/').length === 3 && path.split('/')[2]))
}

function Brand({ navigate, user }) {
  return <Link to={user ? '/dashboard' : '/'} navigate={navigate} className="brand">
    <span className="brand-mark"><BrandMark /></span>{PRODUCT_NAME}
  </Link>
}

function PublicNavigation() {
  return <nav className="marketing-nav" aria-label="Product">
    <a href="#features">Features</a><a href="#how-it-works">How it works</a><a href="#privacy">Privacy</a><a href="#faq">FAQ</a>
  </nav>
}

function NotFound({ navigate, user }) {
  return <main className="not-found">
    <p className="product-kicker">404 · Page unavailable</p>
    <h1>This page could not be found.</h1>
    <p className="muted">Check the address or return to {user ? 'your workspace' : 'the home page'}.</p>
    <Link to={user ? '/dashboard' : '/'} navigate={navigate} className="button primary"><ArrowLeft size={16} />{user ? 'Back to dashboard' : 'Back to home'}</Link>
  </main>
}

export default function App() {
  const restricted = useRelease()
  const noticeRef = useRef(null)
  const profileRef = useRef(null)
  const mainRef = useRef(null)
  const focusOnNavigation = useRef(false)
  const [path, setPath] = useState(window.location.pathname)
  const [theme, setTheme] = useState(() => localStorage.getItem('askmydocs-theme') === 'dark' ? 'dark' : 'light')
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [menuError, setMenuError] = useState('')
  const [navOpen, setNavOpen] = useState(false)
  const [expanded, setExpanded] = useState(() => localStorage.getItem('askmydocs-expanded-nav') === 'true')
  const publicRoute = ['/', '/login', '/register'].includes(path)
  const route = activeRoute(path)
  const privateShell = Boolean(user && !publicRoute)
  const landing = path === '/'
  const workspaceChat = privateShell && route?.to === '/chat'

  useEffect(() => {
    let mounted = true
    const unsubscribe = observeSession(setUser)
    const updatePath = () => { setPath(window.location.pathname); setNavOpen(false) }
    window.addEventListener('popstate', updatePath)
    refreshSession().catch(() => {}).finally(() => { if (mounted) setLoading(false) })
    return () => { mounted = false; unsubscribe(); window.removeEventListener('popstate', updatePath) }
  }, [])

  useEffect(() => { localStorage.setItem('askmydocs-theme', theme) }, [theme])
  useEffect(() => { localStorage.setItem('askmydocs-expanded-nav', String(expanded)) }, [expanded])

  useEffect(() => {
    const label = route?.name ?? ({ '/login': 'Sign in', '/register': 'Create an account' }[path] || 'Page unavailable')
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
        menu.open = false
        if (event.key === 'Escape') menu.querySelector('summary')?.focus()
      }
      if (event.key === 'Escape' && navOpen) {
        setNavOpen(false)
        document.getElementById('mobile-nav-toggle')?.focus()
      }
    }
    document.addEventListener('pointerdown', dismiss)
    document.addEventListener('keydown', dismiss)
    return () => { document.removeEventListener('pointerdown', dismiss); document.removeEventListener('keydown', dismiss) }
  }, [navOpen])

  function navigate(to) {
    if (to !== path || window.location.hash) window.history.pushState({}, '', to)
    if (to !== path) focusOnNavigation.current = true
    setPath(to)
    setNavOpen(false)
    setMenuError('')
    if (profileRef.current) profileRef.current.open = false
  }

  function openPrivacy() {
    const notice = noticeRef.current
    if (!notice) return
    notice.open = true
    notice.querySelector('summary')?.focus()
  }

  const themeControl = (
          <button className="icon-button theme-control" type="button" title={theme === 'light' ? 'Dark mode' : 'Light mode'}
            aria-label={'Use ' + (theme === 'light' ? 'dark' : 'light') + ' mode'}
            onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}>{theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}</button>
  )
  const accountMenu = user && (
    <details ref={profileRef} className="profile-menu">
            <summary title="Account menu">
              <span className="profile-avatar" aria-hidden="true">{user.full_name.split(/\s+/).filter(Boolean).slice(0, 2).map(word => word[0]).join('').toUpperCase()}</span>
              <span className="profile-name">{user.full_name}</span><ChevronDown size={14} />
            </summary>
            <div className="panel profile-options">
              <p className="muted">{user.email}</p>
              <Link to="/settings" navigate={navigate} className="button secondary"><Settings2 size={15} /> Profile settings</Link>
              <button className="button secondary" type="button" onClick={async () => {
                try { await logout(); navigate('/login') }
                catch (error) { setMenuError(error.message) }
              }}><LogOut size={15} /> Sign out</button>
            </div>
          </details>
  )
  const navigationLinks = (chat = false) => navigation
    .filter(({ to }) => !chat || to === '/dashboard' || to === '/documents' || to === '/evaluation')
    .map(({ to, name, icon: Icon }) => <Link key={to} to={to} navigate={navigate} title={name}
      aria-label={chat && to === '/documents' ? 'My Documents' : name} aria-current={route?.to === to ? 'page' : undefined}>
      <Icon size={18} aria-hidden="true" /><span>{chat && to === '/documents' ? <>My <span>Documents</span></> : name}</span>
    </Link>)
  const workspaceNavigation = workspaceChat ? {
    brand: <Brand navigate={navigate} user={user} />,
    links: navigationLinks(true),
    account: <>{accountMenu}{themeControl}</>,
  } : undefined

  let content
  if (landing) content = <Landing navigate={navigate} user={user} restricted={restricted} openPrivacy={openPrivacy} />
  else if (loading) content = <main className="account-page"><div className="loading" role="status">Checking your {PRODUCT_NAME} session…<div /><div /></div></main>
  else if (!publicRoute && !route) content = <NotFound navigate={navigate} user={user} />
  else if (!user || publicRoute) content = <AuthForm key={path} register={path === '/register'} navigate={navigate} protectedRoute={!publicRoute} />
  else if (path === '/dashboard') content = <Dashboard navigate={navigate} />
  else if (path === '/settings') content = <Settings user={user} setUser={setUser} theme={theme} setTheme={setTheme} navigate={navigate} />
  else if (path === '/evaluation') content = <main className="dashboard-page evaluation-page">
    <header className="page-heading"><h1>Evaluation</h1><p className="muted">Review recorded answer, citation and retrieval results on synthetic PDFs.</p></header>
    <EvaluationResults />
  </main>
  else if (route?.to === '/documents') content = <Workspace key="documents" persistent view="documents" path={path} navigate={navigate} />
  else content = <Workspace key={user.id} persistent path={path} navigate={navigate} navigation={workspaceNavigation} />

  const page = landing ? content : <div className="main-content" id="main-content" ref={mainRef} tabIndex={-1}>
    {menuError && <p className="shell-error inline-error" role="alert">{menuError}</p>}
    {privateShell ? <ConsentBoundary user={user}><Suspense fallback={
      <div className="loading route-loading" role="status">Opening workspace…<div /><div /></div>
    }>{content}</Suspense></ConsentBoundary> : content}
  </div>

  return <div className="app" data-theme={theme} data-page={landing ? 'landing' : privateShell ? 'workspace' : 'account'} data-chat-workspace={workspaceChat || undefined}>
    <a className="skip-link" href="#main-content">Skip to content</a>
    {restricted && <ReleaseNotice noticeRef={noticeRef} />}
    <header className="topbar site-header">
      <div className="topbar-inner">
        {privateShell && !workspaceChat && <button type="button" id="mobile-nav-toggle" className="icon-button mobile-nav-toggle" aria-label={navOpen ? 'Close workspace navigation' : 'Open workspace navigation'}
          aria-expanded={navOpen} aria-controls="workspace-nav" onClick={() => setNavOpen(!navOpen)}>{navOpen ? <X size={20} /> : <Menu size={20} />}</button>}
        <Brand navigate={navigate} user={user} />
        {landing && <PublicNavigation />}
        {privateShell && !workspaceChat && route && <span className="header-location">{route.name}</span>}
        <div className="actions header-actions">
          {!workspaceChat && themeControl}
          {landing && !user && <Link to="/login" navigate={navigate} className="button secondary">Sign in</Link>}
          {landing && user && <Link to="/dashboard" navigate={navigate} className="button secondary">Workspace</Link>}
          {privateShell && !workspaceChat && accountMenu}
        </div>
      </div>
    </header>
    {privateShell && !workspaceChat ? <div className="app-layout" data-nav-expanded={expanded} data-mobile-open={navOpen}>
      <aside className="nav-rail">
        <nav id="workspace-nav" aria-label="Workspace navigation">
          {navigationLinks()}
        </nav>
        <button type="button" className="icon-button rail-toggle" aria-label={expanded ? 'Collapse navigation' : 'Expand navigation'}
          aria-controls="workspace-nav" aria-expanded={expanded} title={expanded ? 'Collapse navigation' : 'Expand navigation'} onClick={() => setExpanded(!expanded)}>
          {expanded ? <PanelLeftClose size={19} /> : <PanelLeftOpen size={19} />}
        </button>
      </aside>
      {page}
    </div> : page}
    {restricted && !landing && <footer className="release-footer">
      <button type="button" onClick={openPrivacy}>Privacy &amp; Usage</button>
    </footer>}
  </div>
}
