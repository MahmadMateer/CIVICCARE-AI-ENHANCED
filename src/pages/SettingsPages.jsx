import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Activity, Bell, Bot, Building2, CheckCircle2, Database, Globe,
  HelpCircle, KeyRound, LifeBuoy, Lock, LogOut, Mail, Monitor,
  Palette, Phone, Shield, ShieldAlert, Trash2, Upload, UserCheck, Users
} from 'lucide-react'
import { api, resolveUploadUrl } from '../api.js'
import { clearAuth, getUser, setUser } from '../authStorage.js'
import { SUPPORTED_LANGUAGES, applyAppearance, t } from '../i18n.js'
import { formatDateTime } from '../components/SharedUI.jsx'

export function ProfilePage() {
  const [user, setLocalUser] = useState(getUser())
  const [form, setForm] = useState({ name: user?.name || '', email: user?.email || '', phone: user?.phone || '' })
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')

  useEffect(() => {
    api.get('/auth/me').then((res) => {
      const u = res?.data?.user
      if (u) {
        setLocalUser(u)
        setUser(u)
        setForm({ name: u.name || '', email: u.email || '', phone: u.phone || '' })
      }
    }).catch(() => {})
  }, [])

  async function save(e) {
    e.preventDefault()
    setMsg(''); setErr('')
    try {
      const res = await api.put('/settings/profile', form)
      const updated = { ...user, ...res.data.user }
      setLocalUser(updated)
      setUser(updated)
      setMsg('Profile updated successfully.')
    } catch (error) {
      setErr(error.message || 'Unable to update profile.')
    }
  }

  async function uploadPhoto(e) {
    const file = e.target.files?.[0]
    if (!file) return
    const fd = new FormData()
    fd.append('avatar', file)
    try {
      const res = await api.postForm('/settings/avatar', fd)
      const updated = { ...user, avatar: res.data.avatar }
      setLocalUser(updated)
      setUser(updated)
      setMsg('Profile photo updated.')
    } catch (error) {
      setErr(error.message || 'Avatar upload failed.')
    }
  }

  return (
    <>
      <div className="page-heading">
        <div><small>PROFILE</small><h1>{t('profile')}</h1><p>Manage your personal information and profile photo.</p></div>
      </div>
      {msg && <div className="form-success" style={{ marginBottom: 12 }}>{msg}</div>}
      {err && <div className="form-error" style={{ marginBottom: 12 }}>{err}</div>}
      <section className="panel profile-card">
        <div className="profile-avatar-col">
          <div className="profile-avatar">
            {user?.avatar ? <img src={resolveUploadUrl(user.avatar)} alt={user.name} /> : (user?.name?.split(' ').map((n) => n[0]).join('').slice(0, 2) || 'U')}
          </div>
          <label className="btn btn-outline" style={{ height: 34, fontSize: 11, marginTop: 10 }}>
            <Upload size={13} /> Photo
            <input type="file" hidden accept="image/jpeg,image/png,image/webp" onChange={uploadPhoto} />
          </label>
        </div>
        <form className="profile-form" onSubmit={save}>
          <label>Full name<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></label>
          <label>Email address<input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} disabled={user?.role === 'OFFICER'} /></label>
          <label>Mobile number<input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+91 98765 43210" /></label>
          <button type="submit" className="btn btn-primary">{t('saveChanges')}</button>
        </form>
      </section>
    </>
  )
}

export function CitizenSettings() {
  const navigate = useNavigate()
  const [tab, setTab] = useState('account')
  const [user, setUserState] = useState(getUser())
  const [publicConfig, setPublicConfig] = useState({ contact_email: 'support@civiccare.in', contact_phone: '1800 202 2026' })
  const [profile, setProfile] = useState({ name: '', email: '', phone: '', address: '', city: '', state: '', pincode: '' })
  const [prefs, setPrefs] = useState({
    theme: localStorage.getItem('civiccare_theme') || 'system',
    language: localStorage.getItem('civiccare_lang') || 'en',
    fontSize: localStorage.getItem('civiccare_font') || 'medium',
    sidebarCollapsed: localStorage.getItem('civiccare_sidebar') === 'true',
    emailNotifications: true,
    inAppNotifications: true,
    pushNotifications: false,
    complaintSubmissionNotifications: true,
    departmentAssignmentNotifications: true,
    inProgressNotifications: true,
    resolutionNotifications: true,
  })
  const [pwd, setPwd] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' })
  const [sessions, setSessions] = useState([])
  const [delForm, setDelForm] = useState({ password: '', confirm: '' })
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const [faqOpen, setFaqOpen] = useState(0)

  async function loadAll() {
    try {
      const [sRes, meRes, pubRes, sessRes] = await Promise.all([
        api.get('/settings'),
        api.get('/auth/me'),
        api.get('/system/public-config').catch(() => null),
        api.get('/settings/sessions').catch(() => null),
      ])
      const u = meRes?.data?.user || sRes?.data?.user
      const st = sRes?.data?.settings
      if (u) {
        setUserState(u)
        setUser(u)
        setProfile({
          name: u.name || '',
          email: u.email || '',
          phone: u.phone || '',
          address: u.citizenProfile?.address || '',
          city: u.citizenProfile?.city || '',
          state: u.citizenProfile?.state || '',
          pincode: u.citizenProfile?.pincode || '',
        })
      }
      if (st) {
        setPrefs((p) => ({ ...p, ...st }))
        applyAppearance({ theme: st.theme, fontSize: st.fontSize, language: st.language, sidebarCollapsed: st.sidebarCollapsed })
      }
      if (pubRes?.data?.config) setPublicConfig(pubRes.data.config)
      if (sessRes?.data?.sessions) setSessions(sessRes.data.sessions)
    } catch {
      // ignore
    }
  }

  useEffect(() => { loadAll() }, [])

  async function saveProfile(e) {
    e.preventDefault()
    setMsg(''); setErr('')
    try {
      const res = await api.put('/settings/profile', profile)
      setUser({ ...user, ...res.data.user })
      setMsg('Profile updated successfully.')
    } catch (error) {
      setErr(error.message)
    }
  }

  async function uploadAvatar(e) {
    const file = e.target.files?.[0]
    if (!file) return
    const fd = new FormData()
    fd.append('avatar', file)
    try {
      const res = await api.postForm('/settings/avatar', fd)
      const next = { ...user, avatar: res.data.avatar }
      setUserState(next)
      setUser(next)
      setMsg('Profile photo updated.')
    } catch (error) {
      setErr(error.message)
    }
  }

  async function savePreferences(nextPrefs = prefs) {
    setMsg(''); setErr('')
    try {
      const res = await api.put('/settings', {
        theme: nextPrefs.theme,
        language: nextPrefs.language,
        fontSize: nextPrefs.fontSize,
        sidebarCollapsed: nextPrefs.sidebarCollapsed,
        emailNotifications: nextPrefs.emailNotifications,
        inAppNotifications: nextPrefs.inAppNotifications,
        pushNotifications: nextPrefs.pushNotifications,
        complaintSubmissionNotifications: nextPrefs.complaintSubmissionNotifications,
        departmentAssignmentNotifications: nextPrefs.departmentAssignmentNotifications,
        inProgressNotifications: nextPrefs.inProgressNotifications,
        resolutionNotifications: nextPrefs.resolutionNotifications,
      })
      const saved = res?.data?.settings || nextPrefs
      setPrefs((p) => ({ ...p, ...saved }))
      applyAppearance({
        theme: saved.theme,
        fontSize: saved.fontSize,
        language: saved.language,
        sidebarCollapsed: saved.sidebarCollapsed,
      })
      setMsg('Preferences saved.')
    } catch (error) {
      setErr(error.message)
    }
  }

  async function handlePasswordChange(e) {
    e.preventDefault()
    setMsg(''); setErr('')
    if (pwd.newPassword !== pwd.confirmPassword) {
      setErr('New password and confirmation do not match.')
      return
    }
    try {
      await api.post('/auth/change-password', { currentPassword: pwd.currentPassword, newPassword: pwd.newPassword })
      clearAuth()
      navigate('/citizen/login')
    } catch (error) {
      setErr(error.message)
    }
  }

  async function revokeSession(id) {
    await api.delete(`/settings/sessions/${id}`).catch(() => {})
    setSessions((prev) => prev.filter((s) => s.id !== id))
    setMsg('Session revoked.')
  }

  async function logoutAllSessions() {
    await api.delete('/settings/sessions').catch(() => {})
    clearAuth()
    navigate('/citizen/login')
  }

  async function handleDeleteAccount(e) {
    e.preventDefault()
    setMsg(''); setErr('')
    try {
      await api.delete('/settings/account', delForm)
      clearAuth()
      navigate('/')
    } catch (error) {
      setErr(error.message)
    }
  }

  const faqs = [
    ['How do I report a civic issue?', 'Open Report a Problem, upload or capture a photo, enter details and capture your GPS location, then submit.'],
    ['How can I track my complaint status?', 'Open My Complaints or Track Complaint and enter your Complaint ID (e.g., CC-2026-1048).'],
    ['What does In Progress mean?', 'An officer or municipal department has been assigned and is actively working on resolving the complaint.'],
    ['Can I submit feedback after resolution?', 'Yes! Once a complaint is Resolved, open its details page to give a 1–5 star rating and feedback.'],
  ]

  return (
    <>
      <div className="page-heading">
        <div><small>SETTINGS</small><h1>{t('settings')}</h1><p>Manage your account, notifications, security, appearance, language, and support.</p></div>
      </div>

      {msg && <div className="form-success" style={{ marginBottom: 12 }}>{msg}</div>}
      {err && <div className="form-error" style={{ marginBottom: 12 }}>{err}</div>}

      <section className="panel settings-panel">
        <div className="settings-tabs">
          {[
            ['account', t('account')],
            ['notifications', t('notifications')],
            ['security', t('privacySecurity')],
            ['appearance', t('appearance')],
            ['language', t('language')],
            ['support', t('support')],
          ].map(([key, label]) => (
            <button key={key} type="button" className={`tab ${tab === key ? 'active' : ''}`} onClick={() => setTab(key)}>
              {label}
            </button>
          ))}
        </div>

        <div className="settings-content">
          {tab === 'account' && (
            <>
              <div className="settings-section">
                <h3>Account Information &amp; Photo</h3>
                <div className="avatar-upload-row">
                  <div className="profile-avatar" style={{ width: 64, height: 64, fontSize: 18 }}>
                    {user?.avatar ? <img src={resolveUploadUrl(user.avatar)} alt={user.name} /> : (user?.name?.charAt(0) || 'C')}
                  </div>
                  <div>
                    <strong>{user?.name}</strong>
                    <p style={{ margin: '2px 0' }}>Joined: {formatDateTime(user?.createdAt)} · Last login: {formatDateTime(user?.lastLoginAt)}</p>
                    <label className="btn btn-outline" style={{ height: 34, fontSize: 11 }}>
                      <Upload size={13} /> Change Profile Photo
                      <input type="file" hidden accept="image/jpeg,image/png,image/webp" onChange={uploadAvatar} />
                    </label>
                  </div>
                </div>
              </div>
              <form className="settings-section" onSubmit={saveProfile}>
                <h3>Edit Profile</h3>
                <div className="department-form-grid">
                  <label>Full Name<input value={profile.name} onChange={(e) => setProfile({ ...profile, name: e.target.value })} required /></label>
                  <label>Email Address<input type="email" value={profile.email} onChange={(e) => setProfile({ ...profile, email: e.target.value })} required /></label>
                  <label>Mobile Number<input value={profile.phone} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} placeholder="+91 98765 43210" /></label>
                  <label>City<input value={profile.city} onChange={(e) => setProfile({ ...profile, city: e.target.value })} /></label>
                  <label>State<input value={profile.state} onChange={(e) => setProfile({ ...profile, state: e.target.value })} /></label>
                  <label>Pincode<input value={profile.pincode} onChange={(e) => setProfile({ ...profile, pincode: e.target.value })} /></label>
                  <label className="full-field">Address<input value={profile.address} onChange={(e) => setProfile({ ...profile, address: e.target.value })} /></label>
                </div>
                <button type="submit" className="btn btn-primary">{t('saveChanges')}</button>
              </form>
            </>
          )}

          {tab === 'notifications' && (
            <div className="settings-section">
              <h3><Bell size={16} /> Notification Preferences</h3>
              <p>Choose which complaint updates and delivery channels you want enabled.</p>
              <div className="toggle-list">
                {[
                  ['complaintSubmissionNotifications', 'Complaint submission confirmation notifications'],
                  ['departmentAssignmentNotifications', 'Department & officer assignment notifications'],
                  ['inProgressNotifications', 'In-progress field update notifications'],
                  ['resolutionNotifications', 'Complaint resolution notifications'],
                  ['inAppNotifications', 'In-app dashboard notifications'],
                  ['emailNotifications', 'Email notifications (when SMTP is configured)'],
                  ['pushNotifications', 'Push notifications (browser/push if configured)'],
                ].map(([field, label]) => (
                  <label className="toggle-row" key={field}>
                    <span>{label}</span>
                    <input
                      type="checkbox"
                      checked={Boolean(prefs[field])}
                      onChange={(e) => setPrefs({ ...prefs, [field]: e.target.checked })}
                    />
                  </label>
                ))}
              </div>
              <button type="button" className="btn btn-primary" style={{ marginTop: 12 }} onClick={() => savePreferences()}>
                Save Notification Preferences
              </button>
            </div>
          )}

          {tab === 'security' && (
            <>
              <form className="settings-section" onSubmit={handlePasswordChange}>
                <h3><KeyRound size={16} /> Change Password</h3>
                <label>Current Password<input type="password" value={pwd.currentPassword} onChange={(e) => setPwd({ ...pwd, currentPassword: e.target.value })} required /></label>
                <label>New Password<input type="password" value={pwd.newPassword} onChange={(e) => setPwd({ ...pwd, newPassword: e.target.value })} required /></label>
                <label>Confirm New Password<input type="password" value={pwd.confirmPassword} onChange={(e) => setPwd({ ...pwd, confirmPassword: e.target.value })} required /></label>
                <button type="submit" className="btn btn-primary">Update Password</button>
              </form>

              <div className="settings-section">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                  <h3 style={{ margin: 0 }}><Shield size={16} /> Active Sessions ({sessions.length})</h3>
                  <button type="button" className="btn btn-outline" onClick={logoutAllSessions}><LogOut size={14} /> Logout All Sessions</button>
                </div>
                {sessions.length === 0 ? (
                  <p className="note">No active sessions found.</p>
                ) : (
                  sessions.map((s) => (
                    <div className="session-row" key={s.id}>
                      <div>
                        <strong>{s.isCurrent ? 'Current Session' : 'Active Session'}</strong>
                        <small>{s.ipAddress || 'Unknown IP'} · {s.userAgent?.slice(0, 60) || 'Browser'} · Created {formatDateTime(s.createdAt)}</small>
                      </div>
                      {!s.isCurrent && (
                        <button type="button" className="btn btn-outline" onClick={() => revokeSession(s.id)}>Revoke</button>
                      )}
                    </div>
                  ))
                )}
              </div>

              <div className="settings-section">
                <h3>Data &amp; Privacy Information</h3>
                <p>CIVICCARE stores your complaint photographs, GPS coordinates, and account details solely for municipal grievance resolution and audit transparency. Your personal contact data is never shared with external AI providers.</p>
              </div>

              <form className="settings-section danger" onSubmit={handleDeleteAccount}>
                <h3><Trash2 size={16} /> Delete Account</h3>
                <p>Permanently delete your citizen account and revoke all sessions. This cannot be undone.</p>
                <label>Confirm Password<input type="password" value={delForm.password} onChange={(e) => setDelForm({ ...delForm, password: e.target.value })} required /></label>
                <label>Type <code>DELETE_MY_ACCOUNT</code> to confirm<input value={delForm.confirm} onChange={(e) => setDelForm({ ...delForm, confirm: e.target.value })} placeholder="DELETE_MY_ACCOUNT" required /></label>
                <button type="submit" className="btn btn-outline danger-btn">Permanently Delete Account</button>
              </form>
            </>
          )}

          {tab === 'appearance' && (
            <div className="settings-section">
              <h3><Palette size={16} /> Appearance Preferences</h3>
              <label>
                Theme
                <select value={prefs.theme} onChange={(e) => setPrefs({ ...prefs, theme: e.target.value })}>
                  <option value="system">System Default</option>
                  <option value="light">Light Mode</option>
                  <option value="dark">Dark Mode</option>
                </select>
              </label>
              <label>
                Font Size
                <select value={prefs.fontSize} onChange={(e) => setPrefs({ ...prefs, fontSize: e.target.value })}>
                  <option value="small">Small</option>
                  <option value="medium">Medium</option>
                  <option value="large">Large</option>
                </select>
              </label>
              <label className="toggle-row">
                <span>Compact sidebar mode</span>
                <input
                  type="checkbox"
                  checked={Boolean(prefs.sidebarCollapsed)}
                  onChange={(e) => setPrefs({ ...prefs, sidebarCollapsed: e.target.checked })}
                />
              </label>
              <button type="button" className="btn btn-primary" style={{ marginTop: 12 }} onClick={() => savePreferences()}>
                Save Appearance
              </button>
            </div>
          )}

          {tab === 'language' && (
            <div className="settings-section">
              <h3><Globe size={16} /> Language</h3>
              <p>Select your preferred interface language. All listed languages include active UI translations.</p>
              <label>
                Interface Language
                <select value={prefs.language} onChange={(e) => setPrefs({ ...prefs, language: e.target.value })}>
                  {SUPPORTED_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>{l.label} ({l.nativeLabel})</option>
                  ))}
                </select>
              </label>
              <button type="button" className="btn btn-primary" onClick={() => savePreferences()}>
                Apply Language
              </button>
            </div>
          )}

          {tab === 'support' && (
            <>
              <div className="settings-section">
                <h3><LifeBuoy size={16} /> Help Centre &amp; Contact Support</h3>
                <p>Need help with a complaint or municipal service? Reach our official support desk or launch the CIVICCARE Assistant.</p>
                <div className="support-cards">
                  <div className="support-item"><Mail size={16} /><div><small>Support Email</small><strong>{publicConfig.contact_email}</strong></div></div>
                  <div className="support-item"><Phone size={16} /><div><small>Citizen Helpline</small><strong>{publicConfig.contact_phone}</strong></div></div>
                </div>
                <div style={{ display: 'flex', gap: 10, marginTop: 12, flexWrap: 'wrap' }}>
                  <button type="button" className="btn btn-primary" onClick={() => window.dispatchEvent(new CustomEvent('civiccare:open-chatbot'))}>
                    <Bot size={16} /> Open CIVICCARE AI Assistant
                  </button>
                  <button type="button" className="btn btn-outline" onClick={() => navigate('/citizen/report')}>
                    Report a Civic Issue
                  </button>
                </div>
              </div>
              <div className="settings-section">
                <h3><HelpCircle size={16} /> Frequently Asked Questions</h3>
                {faqs.map(([q, a], idx) => (
                  <div className="faq-item" key={q}>
                    <button type="button" className="faq-q" onClick={() => setFaqOpen(faqOpen === idx ? -1 : idx)}>{q}</button>
                    {faqOpen === idx && <p className="faq-a">{a}</p>}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </section>
    </>
  )
}

export function OfficerSettings() {
  const navigate = useNavigate()
  const [officer, setOfficer] = useState(null)
  const [prefs, setPrefs] = useState({ theme: 'system', fontSize: 'medium', emailNotifications: true, inAppNotifications: true })
  const [availability, setAvailability] = useState('AVAILABLE')
  const [pwd, setPwd] = useState({ currentPassword: '', newPassword: '' })
  const [sessions, setSessions] = useState([])
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')

  useEffect(() => {
    Promise.all([
      api.get('/officers/profile'),
      api.get('/settings'),
      api.get('/settings/sessions').catch(() => null),
    ]).then(([oRes, sRes, sessRes]) => {
      if (oRes?.data?.officer) {
        setOfficer(oRes.data.officer)
        setAvailability(oRes.data.officer.availabilityStatus || 'AVAILABLE')
      }
      if (sRes?.data?.settings) setPrefs((p) => ({ ...p, ...sRes.data.settings }))
      if (sessRes?.data?.sessions) setSessions(sessRes.data.sessions)
    }).catch(() => {})
  }, [])

  async function updateAvailability(val) {
    setAvailability(val); setMsg(''); setErr('')
    try {
      await api.put('/officers/availability', { availabilityStatus: val })
      setMsg(`Availability updated to ${val.replace('_', ' ')}.`)
    } catch (error) {
      setErr(error.message)
    }
  }

  async function savePrefs() {
    setMsg(''); setErr('')
    try {
      const res = await api.put('/settings', prefs)
      applyAppearance({ theme: res.data.settings.theme, fontSize: res.data.settings.fontSize })
      setMsg('Officer preferences saved.')
    } catch (error) {
      setErr(error.message)
    }
  }

  async function updatePassword(e) {
    e.preventDefault()
    setMsg(''); setErr('')
    try {
      await api.post('/auth/change-password', pwd)
      clearAuth()
      navigate('/officer/login')
    } catch (error) {
      setErr(error.message)
    }
  }

  async function logoutAll() {
    await api.delete('/settings/sessions').catch(() => {})
    clearAuth()
    navigate('/officer/login')
  }

  return (
    <>
      <div className="page-heading">
        <div><small>OFFICER SETTINGS</small><h1>Officer Profile &amp; Preferences</h1><p>Manage availability, password, notifications, appearance, and security.</p></div>
      </div>
      {msg && <div className="form-success" style={{ marginBottom: 12 }}>{msg}</div>}
      {err && <div className="form-error" style={{ marginBottom: 12 }}>{err}</div>}

      <section className="panel settings-panel">
        <div className="settings-content">
          <div className="settings-section">
            <h3><UserCheck size={16} /> Officer Information (Read-Only Official Assignment)</h3>
            <div className="department-form-grid">
              <label>Full Name<input value={officer?.user?.name || ''} disabled /></label>
              <label>Employee ID<input value={officer?.employeeId || ''} disabled /></label>
              <label>Assigned Department<input value={officer?.department?.name || ''} disabled /></label>
              <label>Designation<input value={officer?.designation || ''} disabled /></label>
              <label>Official Email<input value={officer?.user?.email || ''} disabled /></label>
              <label>Service Area<input value={officer?.area || 'All zones'} disabled /></label>
            </div>
            <p className="note">Officers cannot change their assigned department, official email, or role permissions. Contact an administrator for updates.</p>
          </div>

          <div className="settings-section">
            <h3>Availability Status</h3>
            <label>
              Current Field Availability
              <select value={availability} onChange={(e) => updateAvailability(e.target.value)}>
                <option value="AVAILABLE">Available</option>
                <option value="BUSY">Busy</option>
                <option value="OFF_DUTY">Off Duty</option>
              </select>
            </label>
          </div>

          <div className="settings-section">
            <h3>Notification &amp; Appearance Preferences</h3>
            <div className="toggle-list" style={{ marginBottom: 12 }}>
              <label className="toggle-row">
                <span>In-app assignment notifications</span>
                <input type="checkbox" checked={Boolean(prefs.inAppNotifications)} onChange={(e) => setPrefs({ ...prefs, inAppNotifications: e.target.checked })} />
              </label>
              <label className="toggle-row">
                <span>Email assignment alerts</span>
                <input type="checkbox" checked={Boolean(prefs.emailNotifications)} onChange={(e) => setPrefs({ ...prefs, emailNotifications: e.target.checked })} />
              </label>
            </div>
            <div className="department-form-grid">
              <label>Theme
                <select value={prefs.theme} onChange={(e) => setPrefs({ ...prefs, theme: e.target.value })}>
                  <option value="system">System Default</option>
                  <option value="light">Light Mode</option>
                  <option value="dark">Dark Mode</option>
                </select>
              </label>
              <label>Font Size
                <select value={prefs.fontSize} onChange={(e) => setPrefs({ ...prefs, fontSize: e.target.value })}>
                  <option value="small">Small</option>
                  <option value="medium">Medium</option>
                  <option value="large">Large</option>
                </select>
              </label>
            </div>
            <button type="button" className="btn btn-primary" onClick={savePrefs}>Save Preferences</button>
          </div>

          <form className="settings-section" onSubmit={updatePassword}>
            <h3><KeyRound size={16} /> Change Password</h3>
            <label>Current Password<input type="password" value={pwd.currentPassword} onChange={(e) => setPwd({ ...pwd, currentPassword: e.target.value })} required /></label>
            <label>New Password<input type="password" value={pwd.newPassword} onChange={(e) => setPwd({ ...pwd, newPassword: e.target.value })} required /></label>
            <button type="submit" className="btn btn-primary">Update Password</button>
          </form>

          <div className="settings-section">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0 }}><Shield size={16} /> Active Sessions ({sessions.length})</h3>
              <button type="button" className="btn btn-outline" onClick={logoutAll}><LogOut size={14} /> Logout All Sessions</button>
            </div>
          </div>
        </div>
      </section>
    </>
  )
}

export function AdminSettings() {
  const [tab, setTab] = useState('platform')
  const [settingsMap, setSettingsMap] = useState({})
  const [secretState, setSecretState] = useState({})
  const [aiStatus, setAiStatus] = useState(null)
  const [testResult, setTestResult] = useState(null)
  const [sysStatus, setSysStatus] = useState(null)
  const [auditLogs, setAuditLogs] = useState([])
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')

  async function loadAll() {
    try {
      const [sRes, aiRes, stRes, logRes] = await Promise.all([
        api.get('/system/settings'),
        api.get('/ai/status'),
        api.get('/system/status'),
        api.get('/system/audit-logs?limit=30'),
      ])
      const list = sRes?.data?.settings || []
      const map = {}
      const secrets = {}
      for (const s of list) {
        map[s.key] = s.isSecret ? '' : s.value
        if (s.isSecret) secrets[s.key] = s.hasValue
      }
      setSettingsMap(map)
      setSecretState(secrets)
      setAiStatus(aiRes?.data || null)
      setSysStatus(stRes?.data || null)
      setAuditLogs(logRes?.data?.logs || [])
    } catch {
      // ignore
    }
  }

  useEffect(() => { loadAll() }, [])

  function setVal(key, value) {
    setSettingsMap((prev) => ({ ...prev, [key]: value }))
  }

  async function saveGroup(keys) {
    setMsg(''); setErr('')
    try {
      const payload = keys.map((key) => ({
        key,
        value: String(settingsMap[key] ?? ''),
        isSecret: key === 'openai_api_key' || key === 'smtp_pass' || key === 'sms_api_key',
      }))
      await api.put('/system/settings/bulk', { settings: payload })
      setMsg('Settings saved to database.')
      await loadAll()
    } catch (error) {
      setErr(error.message || 'Unable to save settings.')
    }
  }

  async function uploadLogo(e) {
    const file = e.target.files?.[0]
    if (!file) return
    const fd = new FormData()
    fd.append('logo', file)
    try {
      await api.postForm('/system/logo', fd)
      setMsg('Platform logo uploaded.')
      await loadAll()
    } catch (error) {
      setErr(error.message)
    }
  }

  async function testAi() {
    setTestResult(null)
    try {
      const res = await api.post('/ai/test', {})
      setTestResult(res?.data)
    } catch (error) {
      setTestResult({ connected: false, message: error.message })
    }
  }

  return (
    <>
      <div className="page-heading">
        <div><small>ADMIN SETTINGS</small><h1>Platform &amp; System Configuration</h1><p>Manage platform identity, departments/officers, security policies, AI configuration, notifications, and live monitoring.</p></div>
      </div>

      {msg && <div className="form-success" style={{ marginBottom: 12 }}>{msg}</div>}
      {err && <div className="form-error" style={{ marginBottom: 12 }}>{err}</div>}

      <section className="panel settings-panel admin-settings">
        <div className="settings-tabs">
          {[
            ['platform', 'Platform'],
            ['org', 'Departments & Officers'],
            ['security', 'Security & Audit'],
            ['ai', 'AI Configuration'],
            ['notifications', 'Notifications'],
            ['monitoring', 'System Monitoring'],
          ].map(([k, label]) => (
            <button key={k} type="button" className={`tab ${tab === k ? 'active' : ''}`} onClick={() => setTab(k)}>
              {label}
            </button>
          ))}
        </div>

        <div className="settings-content">
          {tab === 'platform' && (
            <div className="settings-section">
              <h3><Building2 size={16} /> Platform Configuration</h3>
              <div className="department-form-grid">
                <label>Platform Name<input value={settingsMap.platform_name ?? 'CIVICCARE'} onChange={(e) => setVal('platform_name', e.target.value)} /></label>
                <label>Contact Email<input value={settingsMap.contact_email ?? 'support@civiccare.in'} onChange={(e) => setVal('contact_email', e.target.value)} /></label>
                <label>Contact Number<input value={settingsMap.contact_phone ?? '1800 202 2026'} onChange={(e) => setVal('contact_phone', e.target.value)} /></label>
                <label>Default City<input value={settingsMap.default_city ?? 'Mangaluru'} onChange={(e) => setVal('default_city', e.target.value)} /></label>
                <label>Time Zone
                  <select value={settingsMap.timezone ?? 'Asia/Kolkata'} onChange={(e) => setVal('timezone', e.target.value)}>
                    <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
                    <option value="UTC">UTC</option>
                  </select>
                </label>
                <label>Date Format
                  <select value={settingsMap.date_format ?? 'DD/MM/YYYY'} onChange={(e) => setVal('date_format', e.target.value)}>
                    <option value="DD/MM/YYYY">DD/MM/YYYY</option>
                    <option value="MM/DD/YYYY">MM/DD/YYYY</option>
                    <option value="YYYY-MM-DD">YYYY-MM-DD</option>
                  </select>
                </label>
                <label className="full-field">Office Address<input value={settingsMap.platform_address ?? ''} onChange={(e) => setVal('platform_address', e.target.value)} /></label>
              </div>
              <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 12 }}>
                <label className="btn btn-outline" style={{ height: 38 }}>
                  <Upload size={15} /> Upload Platform Logo
                  <input type="file" hidden accept="image/png,image/jpeg,image/webp,image/svg+xml" onChange={uploadLogo} />
                </label>
                {settingsMap.platform_logo && <img src={resolveUploadUrl(settingsMap.platform_logo)} alt="Logo" style={{ height: 36 }} />}
              </div>
              <button type="button" className="btn btn-primary" onClick={() => saveGroup(['platform_name', 'contact_email', 'contact_phone', 'platform_address', 'default_city', 'timezone', 'date_format'])}>
                Save Platform Settings
              </button>
            </div>
          )}

          {tab === 'org' && (
            <div className="settings-section">
              <h3><Users size={16} /> Department &amp; Officer Configuration</h3>
              <p>Create/edit departments, assign heads, register officers, manage officer permissions, and activate/deactivate accounts.</p>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <Link className="btn btn-primary" to="/admin/departments"><Building2 size={16} /> Open Department Management</Link>
                <Link className="btn btn-navy" to="/admin/officers"><Users size={16} /> Open Officer Management</Link>
                <Link className="btn btn-outline" to="/admin/users">Open User Management</Link>
              </div>
            </div>
          )}

          {tab === 'security' && (
            <>
              <div className="settings-section">
                <h3><ShieldAlert size={16} /> Security &amp; Lockout Policies</h3>
                <div className="department-form-grid">
                  <label>Minimum Password Length<input type="number" value={settingsMap.password_min_length ?? '8'} onChange={(e) => setVal('password_min_length', e.target.value)} /></label>
                  <label>Session Timeout (ms)<input type="number" value={settingsMap.session_timeout_ms ?? '86400000'} onChange={(e) => setVal('session_timeout_ms', e.target.value)} /></label>
                  <label>Max Failed Login Attempts<input type="number" value={settingsMap.max_login_attempts ?? '5'} onChange={(e) => setVal('max_login_attempts', e.target.value)} /></label>
                  <label>Account Lockout Duration (ms)<input type="number" value={settingsMap.lockout_duration_ms ?? '900000'} onChange={(e) => setVal('lockout_duration_ms', e.target.value)} /></label>
                </div>
                <button type="button" className="btn btn-primary" onClick={() => saveGroup(['password_min_length', 'session_timeout_ms', 'max_login_attempts', 'lockout_duration_ms'])}>
                  Save Security Policies
                </button>
              </div>

              <div className="settings-section">
                <h3>Role Permissions Matrix</h3>
                <p><strong>Citizen:</strong> Submit complaints, view own complaints, use CIVICCARE Assistant, submit post-resolution feedback. · <strong>Officer:</strong> View/accept/resolve assigned complaints only; cannot alter citizen GPS/evidence or self-change department. · <strong>Admin:</strong> Full platform governance, analytics, verification, and configuration.</p>
              </div>

              <div className="settings-section">
                <h3>Recent Audit Logs</h3>
                {auditLogs.length === 0 ? (
                  <p className="note">No audit events recorded yet.</p>
                ) : (
                  <div className="audit-list">
                    {auditLogs.map((l) => (
                      <div className="history-item" key={l.id}>
                        <span className="demo-chip">{l.action}</span>
                        <div>
                          <strong>{l.entity} · {l.user?.name || 'System'} ({l.user?.role || '—'})</strong>
                          <small>{formatDateTime(l.createdAt)} · IP {l.ipAddress || '—'}</small>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {tab === 'ai' && (
            <div className="settings-section">
              <h3><Bot size={16} /> AI Configuration</h3>
              <p>
                Current status: <strong>{aiStatus?.demo ? 'Demo Mode' : 'Connected'}</strong> · Provider: <strong>{aiStatus?.provider || 'demo'}</strong> · API Key: <strong>{secretState.openai_api_key || aiStatus?.hasApiKey ? 'Configured (hidden)' : 'Not configured'}</strong>
              </p>
              <div className="department-form-grid">
                <label>AI Chatbot Enabled
                  <select value={settingsMap.ai_enabled ?? 'true'} onChange={(e) => setVal('ai_enabled', e.target.value)}>
                    <option value="true">Enabled</option>
                    <option value="false">Disabled</option>
                  </select>
                </label>
                <label>AI Provider
                  <select value={settingsMap.ai_provider ?? 'demo'} onChange={(e) => setVal('ai_provider', e.target.value)}>
                    <option value="demo">Demo Mode (DB-backed)</option>
                    <option value="openai">OpenAI Compatible API</option>
                  </select>
                </label>
                <label>AI Model<input value={settingsMap.ai_model ?? 'civiccare-assistant-v1'} onChange={(e) => setVal('ai_model', e.target.value)} /></label>
                <label>Max Response Tokens<input type="number" value={settingsMap.ai_max_tokens ?? '500'} onChange={(e) => setVal('ai_max_tokens', e.target.value)} /></label>
                <label>AI Request Limit / min<input type="number" value={settingsMap.ai_rate_limit ?? '30'} onChange={(e) => setVal('ai_rate_limit', e.target.value)} /></label>
                <label>Replace Secret API Key (write-only, never displayed)
                  <input
                    type="password"
                    value={settingsMap.openai_api_key ?? ''}
                    onChange={(e) => setVal('openai_api_key', e.target.value)}
                    placeholder={secretState.openai_api_key ? '•••••••• (leave blank to keep existing)' : 'Enter new API key'}
                  />
                </label>
                <label className="full-field">System Prompt
                  <textarea value={settingsMap.ai_system_prompt ?? ''} onChange={(e) => setVal('ai_system_prompt', e.target.value)} placeholder="Leave blank for default CIVICCARE Assistant safety prompt" />
                </label>
              </div>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-primary" onClick={() => saveGroup(['ai_enabled', 'ai_provider', 'ai_model', 'ai_max_tokens', 'ai_rate_limit', 'ai_system_prompt', 'openai_api_key'])}>
                  Save AI Configuration
                </button>
                <button type="button" className="btn btn-outline" onClick={testAi}>Test AI Connection</button>
              </div>
              {testResult && (
                <p className="note" style={{ marginTop: 10 }}>
                  <strong>Connection Test:</strong> {testResult.message}
                </p>
              )}
            </div>
          )}

          {tab === 'notifications' && (
            <div className="settings-section">
              <h3><Mail size={16} /> Email, SMS &amp; Template Configuration</h3>
              <div className="department-form-grid">
                <label>Email Notifications Enabled
                  <select value={settingsMap.email_notifications_enabled ?? 'true'} onChange={(e) => setVal('email_notifications_enabled', e.target.value)}>
                    <option value="true">Enabled</option>
                    <option value="false">Disabled</option>
                  </select>
                </label>
                <label>SMTP Host<input value={settingsMap.smtp_host ?? ''} onChange={(e) => setVal('smtp_host', e.target.value)} placeholder="smtp.example.com" /></label>
                <label>SMTP Port<input value={settingsMap.smtp_port ?? '587'} onChange={(e) => setVal('smtp_port', e.target.value)} /></label>
                <label>SMTP From Address<input value={settingsMap.smtp_from ?? 'noreply@civiccare.in'} onChange={(e) => setVal('smtp_from', e.target.value)} /></label>
                <label>SMS Notifications Enabled
                  <select value={settingsMap.sms_notifications_enabled ?? 'false'} onChange={(e) => setVal('sms_notifications_enabled', e.target.value)}>
                    <option value="false">Disabled</option>
                    <option value="true">Enabled</option>
                  </select>
                </label>
                <label>SMS Provider<input value={settingsMap.sms_provider ?? ''} onChange={(e) => setVal('sms_provider', e.target.value)} placeholder="Optional provider name" /></label>
                <label className="full-field">Default Resolution Notification Template
                  <textarea
                    value={settingsMap.tpl_resolution ?? 'Your complaint {{complaintNumber}} has been resolved by {{department}}.'}
                    onChange={(e) => setVal('tpl_resolution', e.target.value)}
                  />
                </label>
              </div>
              <button type="button" className="btn btn-primary" onClick={() => saveGroup(['email_notifications_enabled', 'smtp_host', 'smtp_port', 'smtp_from', 'sms_notifications_enabled', 'sms_provider', 'tpl_resolution'])}>
                Save Notification Configuration
              </button>
            </div>
          )}

          {tab === 'monitoring' && (
            <>
              <div className="settings-section">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                  <h3 style={{ margin: 0 }}><Activity size={16} /> Live System Health</h3>
                  <button type="button" className="btn btn-outline" onClick={loadAll}>Refresh Status</button>
                </div>
                <div className="monitor-grid">
                  <div className="monitor-card"><Monitor size={18} /><div><small>Backend Service</small><strong>{sysStatus?.backend || 'online'} ({sysStatus?.uptimeSeconds ?? 0}s)</strong></div></div>
                  <div className="monitor-card"><Database size={18} /><div><small>PostgreSQL Database</small><strong>{sysStatus?.database || 'unknown'}</strong></div></div>
                  <div className="monitor-card"><Bot size={18} /><div><small>AI Service</small><strong>{sysStatus?.ai || 'demo_mode'}</strong></div></div>
                  <div className="monitor-card"><CheckCircle2 size={18} /><div><small>Uploads Storage</small><strong>{sysStatus?.storage?.fileCount ?? 0} files ({sysStatus?.storage?.totalMB ?? '0.00'} MB)</strong></div></div>
                </div>
              </div>

              <div className="settings-section">
                <h3><Lock size={16} /> API Error Monitoring ({sysStatus?.apiErrorsCount ?? 0})</h3>
                {!(sysStatus?.recentErrors?.length) ? (
                  <p className="note">No recent API errors recorded in this session.</p>
                ) : (
                  sysStatus.recentErrors.map((e) => (
                    <div className="history-item" key={e.id}>
                      <span className="account-status inactive">{e.statusCode}</span>
                      <div><strong>{e.method} {e.path}</strong><small>{e.message} · {formatDateTime(e.timestamp)}</small></div>
                    </div>
                  ))
                )}
              </div>

              <div className="settings-section">
                <h3>Recent System Activity</h3>
                {(sysStatus?.recentActivity || []).map((a) => (
                  <div className="history-item" key={a.id}>
                    <span className="demo-chip">{a.action}</span>
                    <div><strong>{a.entity} · {a.user?.name || 'System'}</strong><small>{formatDateTime(a.createdAt)}</small></div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </section>
    </>
  )
}
