import { Component, useEffect, useState } from 'react'
import { BrowserRouter, Link, Navigate, Route, Routes, useNavigate, useSearchParams } from 'react-router-dom'
import {
  AlertTriangle, ArrowRight, BarChart3, Bell, Building2, Camera, CheckCircle2,
  CircleUserRound, FileText, Globe, LayoutDashboard, LogOut, Map as MapIcon,
  Menu, Search, Settings, ShieldCheck, TrendingUp, Users
} from 'lucide-react'
import 'leaflet/dist/leaflet.css'
import './App.css'
import Chatbot from './components/Chatbot.jsx'
import { api, hydrateSession } from './api.js'
import { clearAuth, getToken, getUser, setToken, setUser } from './authStorage.js'
import { applyAppearance, getSavedAppearance, t } from './i18n.js'
import { Brand } from './components/SharedUI.jsx'
import { LandingPage, PublicIssuesPage } from './pages/LandingPage.jsx'
import {
  CitizenDashboard, ComplaintsList, NearbyIssuesPage, NotificationsPage, ReportProblem, TrackComplaint
} from './pages/CitizenPages.jsx'
import {
  OfficerComplaints, OfficerDashboard, OfficerDetail, OfficerMap
} from './pages/OfficerPages.jsx'
import {
  AdminAnalyticsPage, AdminComplaints, AdminDashboard, AdminDetail,
  AdminMap, DepartmentManagement, OfficerManagement, UserManagement
} from './pages/AdminPages.jsx'
import {
  AdminSettings, CitizenSettings, OfficerSettings, ProfilePage
} from './pages/SettingsPages.jsx'

function LoginPage({ role = 'citizen', platformConfig }) {
  const [searchParams] = useSearchParams()
  const [isRegister, setIsRegister] = useState(role === 'citizen' && searchParams.get('mode') === 'register')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [form, setForm] = useState({ name: '', identifier: '', phone: '', password: '' })
  const navigate = useNavigate()
  const admin = role === 'admin'
  const officer = role === 'officer'

  useEffect(() => {
    if (role === 'citizen' && searchParams.get('mode') === 'register') {
      setIsRegister(true)
    }
  }, [role, searchParams])

  async function submit(e) {
    e.preventDefault()
    setError('')
    if (!form.identifier.trim() || !form.password) {
      setError('Please enter both required fields.')
      return
    }
    if (isRegister && !form.name.trim()) {
      setError('Please enter your full name.')
      return
    }

    setSubmitting(true)
    try {
      const res = isRegister
        ? await api.post('/auth/register', {
            name: form.name.trim(),
            email: form.identifier.trim(),
            password: form.password,
            phone: form.phone.trim() || undefined,
          })
        : await api.post('/auth/login', {
            identifier: form.identifier.trim(),
            password: form.password,
            expectedRole: role.toUpperCase(),
          })

      const { user, accessToken } = res.data
      setToken(accessToken)
      setUser(user)
      if (user?.settings) {
        applyAppearance({
          theme: user.settings.theme,
          fontSize: user.settings.fontSize,
          language: user.settings.language,
          sidebarCollapsed: user.settings.sidebarCollapsed,
        })
      }
      const userRole = String(user.role || '').toLowerCase()
      navigate(userRole === 'admin' ? '/admin/dashboard' : userRole === 'officer' ? '/officer/dashboard' : '/citizen/dashboard')
    } catch (err) {
      setError(err.message || 'Authentication failed. Please check your credentials and try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className={`auth-page ${admin ? 'admin-auth' : ''}`}>
      <Link className="auth-back" to="/">← Back to website</Link>
      <div className="auth-shell">
        <aside className="auth-aside">
          <Brand light platformConfig={platformConfig} />
          <div>
            <div className="auth-icon">{admin || officer ? <ShieldCheck /> : <Building2 />}</div>
            <h2>{admin ? 'Municipal command centre' : officer ? 'Field operations workspace' : 'Together, for a better city.'}</h2>
            <p>{admin ? 'Manage complaints, assign departments and coordinate faster resolutions.' : officer ? 'Receive assigned complaints and complete verified field work.' : 'Report issues, follow progress and make your neighbourhood heard.'}</p>
          </div>
          <div className="auth-proof"><strong>Verified</strong><span>secure civic reporting &amp;<br />real-time municipal tracking</span></div>
        </aside>
        <main className="auth-form-wrap">
          <form className="auth-form" onSubmit={submit}>
            <div className="auth-heading">
              <span>{admin ? 'ADMIN PORTAL' : officer ? 'OFFICER PORTAL' : 'CITIZEN PORTAL'}</span>
              <h1>{isRegister ? 'Create your account' : admin || officer ? 'Secure portal login' : 'Welcome back'}</h1>
              <p>{isRegister ? 'Join your local civic community' : admin ? 'Use your municipal administrator credentials' : officer ? 'Use your official Employee ID or official email' : 'Sign in to manage your civic complaints'}</p>
            </div>
            {error && <div className="form-error" role="alert">{error}</div>}
            {isRegister && (
              <>
                <label>Full name<input placeholder="Ananya Rao" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></label>
                <label>Mobile number (optional)<input placeholder="+91 98765 43210" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></label>
              </>
            )}
            <label>
              {admin ? 'Admin email' : officer ? 'Employee ID or official email' : 'Email address'}
              <input
                placeholder={admin ? 'admin@civiccare.in' : officer ? 'EMP-4101 or arjun.naik@civiccare.in' : 'ananya@civiccare.in'}
                value={form.identifier}
                onChange={(e) => setForm({ ...form, identifier: e.target.value })}
                required
              />
            </label>
            <label>
              Password
              <div className="password-input">
                <input type="password" placeholder="Enter your password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required />
              </div>
            </label>
            <button className="btn btn-primary auth-submit" type="submit" disabled={submitting}>
              {submitting ? 'Please wait…' : isRegister ? 'Create account' : admin ? 'Secure login' : 'Sign in'}<ArrowRight size={18} />
            </button>
            {!admin && !officer && (
              <p className="auth-switch">
                {isRegister ? 'Already have an account?' : 'New to CivicCare?'}{' '}
                <button type="button" onClick={() => { setIsRegister(!isRegister); setError('') }}>
                  {isRegister ? 'Sign in' : 'Register account'}
                </button>
              </p>
            )}
          </form>
        </main>
      </div>
    </div>
  )
}

class AppErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false, message: '' }
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, message: error?.message || 'An unexpected interface error occurred.' }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="error-boundary-screen" role="alert">
          <div className="panel error-boundary-card">
            <AlertTriangle size={28} />
            <h1>Something went wrong</h1>
            <p>{this.state.message}</p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                this.setState({ hasError: false, message: '' })
                window.location.assign('/')
              }}
            >
              Return to Home
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

function UnauthorizedListener() {
  const navigate = useNavigate()
  useEffect(() => {
    const onUnauthorized = () => {
      if (window.location.pathname !== '/' && !window.location.pathname.endsWith('/login')) {
        navigate('/citizen/login', { replace: true })
      }
    }
    window.addEventListener('civiccare:unauthorized', onUnauthorized)
    return () => window.removeEventListener('civiccare:unauthorized', onUnauthorized)
  }, [navigate])
  return null
}

function Protected({ role, authReady, children }) {
  if (!authReady) {
    return <div className="panel empty-state" style={{ margin: '48px auto', maxWidth: 420 }}>Restoring secure session…</div>
  }
  const user = getUser()
  const token = getToken()
  if (!user || !token) return <Navigate to={`/${role}/login`} replace />
  const userRole = String(user.role || '').toLowerCase()
  if (userRole !== role) {
    const target = userRole === 'admin' ? '/admin/dashboard' : userRole === 'officer' ? '/officer/dashboard' : '/citizen/dashboard'
    return <Navigate to={target} replace />
  }
  return children
}

function PortalShell({ role, nav, children, platformConfig, showChatbot = false }) {
  const [mobile, setMobile] = useState(false)
  const [unreadCount, setUnreadCount] = useState(0)
  const [collapsed, setCollapsed] = useState(getSavedAppearance().sidebarCollapsed)
  const user = getUser()
  const navigate = useNavigate()

  useEffect(() => {
    const sync = () => setCollapsed(getSavedAppearance().sidebarCollapsed)
    window.addEventListener('civiccare:preferences-changed', sync)
    return () => window.removeEventListener('civiccare:preferences-changed', sync)
  }, [])

  useEffect(() => {
    api.get('/notifications?unreadOnly=true&limit=1')
      .then((res) => setUnreadCount(res?.data?.unreadCount || 0))
      .catch(() => {})
  }, [])

  async function logout() {
    await api.post('/auth/logout', {}).catch(() => {})
    clearAuth()
    navigate('/')
  }

  const sidebarClass = role === 'admin' ? 'admin-sidebar' : role === 'officer' ? 'officer-sidebar' : ''
  const shellClass = role === 'admin' ? 'admin-shell' : role === 'officer' ? 'officer-shell' : ''

  return (
    <div className={`app-shell ${shellClass} ${collapsed ? 'sidebar-compact' : ''}`}>
      <a className="skip-link" href="#portal-main">Skip to main content</a>
      <aside className={`sidebar ${sidebarClass} ${mobile ? 'mobile-open' : ''}`}>
        <Brand light={role !== 'citizen'} platformConfig={platformConfig} />
        <nav aria-label={`${role} sidebar navigation`}>
          {nav.map(([Icon, label, to, badge]) => (
            <Link key={to} to={to} onClick={() => setMobile(false)} title={label}>
              <Icon size={19} />
              <span className="nav-label">{label}</span>
              {badge > 0 && <b>{badge}</b>}
            </Link>
          ))}
        </nav>
        <button className="logout" onClick={logout}><LogOut size={19} /><span className="nav-label">{t('logout')}</span></button>
      </aside>
      {mobile && <div className="sidebar-backdrop" onClick={() => setMobile(false)} />}
      <div className="app-main">
        <header className="app-header">
          <button className="mobile-menu" onClick={() => setMobile(true)} aria-label="Open menu"><Menu /></button>
          <div className="search-box">
            <Search />
            <input
              aria-label={t('searchComplaints')}
              placeholder={t('searchComplaints')}
              onKeyDown={(e) => {
                const q = e.currentTarget.value.trim()
                if (e.key === 'Enter' && q) {
                  navigate(`/${role}/complaints?query=${encodeURIComponent(q)}`)
                }
              }}
            />
          </div>
          <Link className="header-icon" to={`/${role}/notifications`} aria-label="Notifications">
            <Bell />
            {unreadCount > 0 && <i />}
          </Link>
          <div className="header-profile">
            <div>{user?.name?.split(' ').map((n) => n[0]).join('').slice(0, 2) || 'U'}</div>
            <span><strong>{user?.name || 'User'}</strong><small>{role.charAt(0).toUpperCase() + role.slice(1)}</small></span>
          </div>
        </header>
        <main id="portal-main" className="dashboard-main">{children}</main>
      </div>
      {showChatbot && <Chatbot />}
    </div>
  )
}

function CitizenLayout({ children, platformConfig }) {
  const [, setLangTick] = useState(0)
  useEffect(() => {
    const onPref = () => setLangTick((n) => n + 1)
    window.addEventListener('civiccare:preferences-changed', onPref)
    return () => window.removeEventListener('civiccare:preferences-changed', onPref)
  }, [])

  const nav = [
    [LayoutDashboard, t('overview'), '/citizen/dashboard'],
    [Camera, t('reportProblem'), '/citizen/report'],
    [FileText, t('myComplaints'), '/citizen/complaints'],
    [Search, t('trackComplaint'), '/citizen/track'],
    [Globe, 'Nearby Issues', '/citizen/nearby'],
    [Bell, t('notifications'), '/citizen/notifications'],
    [Settings, t('settings'), '/citizen/settings'],
    [CircleUserRound, t('profile'), '/citizen/profile'],
  ]
  return <PortalShell role="citizen" nav={nav} platformConfig={platformConfig} showChatbot>{children}</PortalShell>
}

function AdminLayout({ children, platformConfig }) {
  const nav = [
    [LayoutDashboard, 'Dashboard', '/admin/dashboard'],
    [FileText, 'All Complaints', '/admin/complaints'],
    [AlertTriangle, 'New Complaints', '/admin/new'],
    [Building2, 'Departments', '/admin/departments'],
    [Users, 'Officers', '/admin/officers'],
    [MapIcon, 'Map View', '/admin/map'],
    [BarChart3, 'Analytics', '/admin/analytics'],
    [Users, 'User Management', '/admin/users'],
    [Bell, 'Notifications', '/admin/notifications'],
    [Settings, 'Settings', '/admin/settings'],
  ]
  return <PortalShell role="admin" nav={nav} platformConfig={platformConfig}>{children}</PortalShell>
}

function OfficerLayout({ children, platformConfig }) {
  const nav = [
    [LayoutDashboard, 'Overview', '/officer/dashboard'],
    [FileText, 'Assigned Complaints', '/officer/complaints'],
    [AlertTriangle, 'New Assignments', '/officer/new'],
    [TrendingUp, 'In-Progress Work', '/officer/progress'],
    [CheckCircle2, 'Resolved Complaints', '/officer/resolved'],
    [MapIcon, 'Location Map', '/officer/map'],
    [Bell, 'Notifications', '/officer/notifications'],
    [Settings, 'Settings', '/officer/settings'],
    [CircleUserRound, 'My Profile', '/officer/profile'],
  ]
  return <PortalShell role="officer" nav={nav} platformConfig={platformConfig}>{children}</PortalShell>
}

export default function App() {
  const [platformConfig, setPlatformConfig] = useState(null)
  const [authReady, setAuthReady] = useState(() => Boolean(getToken() || !getUser()))

  useEffect(() => {
    const saved = getSavedAppearance()
    applyAppearance(saved)
    api.get('/system/public-config')
      .then((res) => { if (res?.data?.config) setPlatformConfig(res.data.config) })
      .catch(() => {})

    if (!getToken() && getUser()) {
      hydrateSession().finally(() => setAuthReady(true))
    } else {
      setAuthReady(true)
    }
  }, [])

  return (
    <AppErrorBoundary>
      <BrowserRouter>
        <UnauthorizedListener />
        <Routes>
          <Route path="/" element={<LandingPage platformConfig={platformConfig} />} />
          <Route path="/public-issues" element={<PublicIssuesPage platformConfig={platformConfig} />} />
          <Route path="/citizen/login" element={<LoginPage role="citizen" platformConfig={platformConfig} />} />
          <Route path="/admin/login" element={<LoginPage role="admin" platformConfig={platformConfig} />} />
          <Route path="/officer/login" element={<LoginPage role="officer" platformConfig={platformConfig} />} />

          <Route path="/citizen/dashboard" element={<Protected role="citizen" authReady={authReady}><CitizenLayout platformConfig={platformConfig}><CitizenDashboard /></CitizenLayout></Protected>} />
          <Route path="/citizen/report" element={<Protected role="citizen" authReady={authReady}><CitizenLayout platformConfig={platformConfig}><ReportProblem /></CitizenLayout></Protected>} />
          <Route path="/citizen/complaints" element={<Protected role="citizen" authReady={authReady}><CitizenLayout platformConfig={platformConfig}><ComplaintsList /></CitizenLayout></Protected>} />
          <Route path="/citizen/track" element={<Protected role="citizen" authReady={authReady}><CitizenLayout platformConfig={platformConfig}><TrackComplaint /></CitizenLayout></Protected>} />
          <Route path="/citizen/track/:id" element={<Protected role="citizen" authReady={authReady}><CitizenLayout platformConfig={platformConfig}><TrackComplaint /></CitizenLayout></Protected>} />
          <Route path="/citizen/nearby" element={<Protected role="citizen" authReady={authReady}><CitizenLayout platformConfig={platformConfig}><NearbyIssuesPage /></CitizenLayout></Protected>} />
          <Route path="/citizen/notifications" element={<Protected role="citizen" authReady={authReady}><CitizenLayout platformConfig={platformConfig}><NotificationsPage /></CitizenLayout></Protected>} />
          <Route path="/citizen/profile" element={<Protected role="citizen" authReady={authReady}><CitizenLayout platformConfig={platformConfig}><ProfilePage /></CitizenLayout></Protected>} />
          <Route path="/citizen/settings" element={<Protected role="citizen" authReady={authReady}><CitizenLayout platformConfig={platformConfig}><CitizenSettings /></CitizenLayout></Protected>} />

          <Route path="/admin/dashboard" element={<Protected role="admin" authReady={authReady}><AdminLayout platformConfig={platformConfig}><AdminDashboard /></AdminLayout></Protected>} />
          <Route path="/admin/complaints" element={<Protected role="admin" authReady={authReady}><AdminLayout platformConfig={platformConfig}><AdminComplaints /></AdminLayout></Protected>} />
          <Route path="/admin/new" element={<Protected role="admin" authReady={authReady}><AdminLayout platformConfig={platformConfig}><AdminComplaints defaultStatus="PENDING" /></AdminLayout></Protected>} />
          <Route path="/admin/complaint/:id" element={<Protected role="admin" authReady={authReady}><AdminLayout platformConfig={platformConfig}><AdminDetail /></AdminLayout></Protected>} />
          <Route path="/admin/map" element={<Protected role="admin" authReady={authReady}><AdminLayout platformConfig={platformConfig}><AdminMap /></AdminLayout></Protected>} />
          <Route path="/admin/departments" element={<Protected role="admin" authReady={authReady}><AdminLayout platformConfig={platformConfig}><DepartmentManagement /></AdminLayout></Protected>} />
          <Route path="/admin/officers" element={<Protected role="admin" authReady={authReady}><AdminLayout platformConfig={platformConfig}><OfficerManagement /></AdminLayout></Protected>} />
          <Route path="/admin/analytics" element={<Protected role="admin" authReady={authReady}><AdminLayout platformConfig={platformConfig}><AdminAnalyticsPage /></AdminLayout></Protected>} />
          <Route path="/admin/users" element={<Protected role="admin" authReady={authReady}><AdminLayout platformConfig={platformConfig}><UserManagement /></AdminLayout></Protected>} />
          <Route path="/admin/notifications" element={<Protected role="admin" authReady={authReady}><AdminLayout platformConfig={platformConfig}><NotificationsPage /></AdminLayout></Protected>} />
          <Route path="/admin/settings" element={<Protected role="admin" authReady={authReady}><AdminLayout platformConfig={platformConfig}><AdminSettings /></AdminLayout></Protected>} />

          <Route path="/officer/dashboard" element={<Protected role="officer" authReady={authReady}><OfficerLayout platformConfig={platformConfig}><OfficerDashboard /></OfficerLayout></Protected>} />
          <Route path="/officer/complaints" element={<Protected role="officer" authReady={authReady}><OfficerLayout platformConfig={platformConfig}><OfficerComplaints /></OfficerLayout></Protected>} />
          <Route path="/officer/new" element={<Protected role="officer" authReady={authReady}><OfficerLayout platformConfig={platformConfig}><OfficerComplaints filterStatus="ALL" mode="new" /></OfficerLayout></Protected>} />
          <Route path="/officer/progress" element={<Protected role="officer" authReady={authReady}><OfficerLayout platformConfig={platformConfig}><OfficerComplaints filterStatus="IN_PROGRESS" /></OfficerLayout></Protected>} />
          <Route path="/officer/resolved" element={<Protected role="officer" authReady={authReady}><OfficerLayout platformConfig={platformConfig}><OfficerComplaints filterStatus="RESOLVED" /></OfficerLayout></Protected>} />
          <Route path="/officer/map" element={<Protected role="officer" authReady={authReady}><OfficerLayout platformConfig={platformConfig}><OfficerMap /></OfficerLayout></Protected>} />
          <Route path="/officer/complaint/:id" element={<Protected role="officer" authReady={authReady}><OfficerLayout platformConfig={platformConfig}><OfficerDetail /></OfficerLayout></Protected>} />
          <Route path="/officer/notifications" element={<Protected role="officer" authReady={authReady}><OfficerLayout platformConfig={platformConfig}><NotificationsPage /></OfficerLayout></Protected>} />
          <Route path="/officer/profile" element={<Protected role="officer" authReady={authReady}><OfficerLayout platformConfig={platformConfig}><ProfilePage /></OfficerLayout></Protected>} />
          <Route path="/officer/settings" element={<Protected role="officer" authReady={authReady}><OfficerLayout platformConfig={platformConfig}><OfficerSettings /></OfficerLayout></Protected>} />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AppErrorBoundary>
  )
}
