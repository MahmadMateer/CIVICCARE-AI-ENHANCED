import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  Bell, Building2, Camera, CheckCircle2, ChevronRight, Clock3, FileText,
  Image as ImageIcon, LayoutGrid, List, LocateFixed, MapPin, Search,
  Sparkles, Star, TrendingUp, Upload, X, ArrowRight, Phone, Mail, AlertCircle, Check
} from 'lucide-react'
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis
} from 'recharts'
import { api, resolveUploadUrl } from '../api.js'
import { getUser } from '../authStorage.js'
import { t } from '../i18n.js'
import { PublicIssuesExplorer } from './PublicIssuesSection.jsx'
import {
  AuthImage, CameraCapture, MapPicker, PriorityBadge, StatusBadge,
  dataUrlToFile, formatDate, formatDateTime, formatStatus
} from '../components/SharedUI.jsx'

const CATEGORIES = [
  'Road Maintenance',
  'Sanitation',
  'Water Supply',
  'Electrical',
  'Drainage',
  'Public Infrastructure',
  'Traffic and Road Safety',
  'Public Health',
]

const CATEGORY_TO_DEPARTMENT = {
  'Road Maintenance': 'Road Maintenance Department',
  Sanitation: 'Sanitation Department',
  'Water Supply': 'Water Supply Department',
  Electrical: 'Electrical Department',
  Drainage: 'Drainage Department',
  'Public Infrastructure': 'Public Works Department',
  'Traffic and Road Safety': 'Traffic Engineering Department',
  'Public Health': 'Public Health Department',
}

const CHART_COLORS = ['#173764', '#20a878', '#f5a623', '#7666d6', '#557da9', '#d9534f']

export function CitizenDashboard() {
  const user = getUser()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    api.get('/citizens/dashboard-stats')
      .then((res) => { if (active) setData(res.data) })
      .catch((err) => { if (active) setError(err.message || 'Unable to load dashboard data.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  const stats = data?.stats || { total: 0, pending: 0, assigned: 0, inProgress: 0, resolved: 0 }
  const recent = data?.recentComplaints || []
  const notifications = data?.latestNotifications || []
  const byCategory = data?.byCategory || []
  const byStatus = data?.byStatus || []
  const monthlyTrend = data?.monthlyTrend || []

  return (
    <>
      <div className="page-heading">
        <div>
          <small>CITIZEN DASHBOARD</small>
          <h1>{t('welcomeBack')}, {user?.name?.split(' ')[0] || 'Citizen'}</h1>
          <p>Track your reported civic issues, municipal progress, and notifications.</p>
        </div>
        <Link className="btn btn-primary" to="/citizen/report">
          <Camera size={18} />{t('reportNewProblem')}
        </Link>
      </div>

      {draftNotice && (
        <div className="form-success" style={{ marginBottom: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <span>{draftNotice}</span>
          <button type="button" className="btn btn-outline" style={{ height: 32, fontSize: 11 }} onClick={discardDraft}>Discard Draft</button>
        </div>
      )}
      {error && <div className="form-error" style={{ marginBottom: 16 }}>{error}</div>}

      <section className="metric-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))' }}>
        {[
          [t('totalComplaints'), stats.total, FileText, 'blue'],
          [t('pending'), stats.pending, Clock3, 'amber'],
          ['Assigned', stats.assigned || 0, Building2, 'blue'],
          [t('inProgress'), stats.inProgress, TrendingUp, 'purple'],
          [t('resolved'), stats.resolved, CheckCircle2, 'green'],
        ].map(([label, value, Icon, color]) => (
          <article className="metric-card" key={label}>
            <div className={`metric-icon ${color}`}><Icon /></div>
            <div><span>{label}</span><strong>{loading ? '—' : value}</strong></div>
            <ChevronRight />
          </article>
        ))}
      </section>

      <section className="admin-chart-grid citizen-charts">
        <article className="panel chart-panel">
          <div className="panel-head">
            <div><h3>Monthly reporting activity</h3><p>Your submitted complaints by month</p></div>
          </div>
          {monthlyTrend.length ? (
            <ResponsiveContainer width="100%" height={220}>
              <AreaChart data={monthlyTrend}>
                <defs>
                  <linearGradient id="citArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#20a878" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="#20a878" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="name" />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Area type="monotone" dataKey="value" stroke="#20a878" strokeWidth={3} fill="url(#citArea)" />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <div className="chart-empty">No monthly reporting activity yet.</div>
          )}
        </article>

        <article className="panel chart-panel">
          <div className="panel-head">
            <div><h3>Category &amp; status breakdown</h3><p>Distribution across your complaints</p></div>
          </div>
          {byCategory.length ? (
            <div className="pie-wrap">
              <ResponsiveContainer width="55%" height={210}>
                <PieChart>
                  <Pie data={byCategory} dataKey="value" innerRadius={50} outerRadius={75} paddingAngle={3}>
                    {byCategory.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
              <div className="pie-legend">
                {byCategory.map((c, i) => (
                  <div key={c.name}>
                    <i style={{ background: CHART_COLORS[i % CHART_COLORS.length] }} />
                    <span>{c.name}</span>
                    <strong>{c.value}</strong>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="chart-empty">Submit a complaint to see category breakdown.</div>
          )}
        </article>
      </section>

      {byStatus.some((s) => s.value > 0) && (
        <section className="panel chart-panel" style={{ marginBottom: 16 }}>
          <div className="panel-head">
            <div><h3>Complaint status chart</h3><p>Current status counts across all your reports</p></div>
          </div>
          <ResponsiveContainer width="100%" height={210}>
            <BarChart data={byStatus}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="name" />
              <YAxis allowDecimals={false} />
              <Tooltip />
              <Bar dataKey="value" fill="#173764" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </section>
      )}

      <section className="dashboard-grid">
        <article className="panel recent-panel">
          <div className="panel-head">
            <div><h3>{t('recentComplaints')}</h3><p>Your latest reported issues</p></div>
            <Link to="/citizen/complaints">View all</Link>
          </div>
          <div className="complaint-list">
            {!loading && recent.length === 0 && (
              <div className="empty-state">No complaints submitted yet. Click "Report New Problem" to file one.</div>
            )}
            {recent.map((item) => (
              <Link className="complaint-row" to={`/citizen/track/${item.complaintNumber}`} key={item.id}>
                <div className="complaint-thumb">
                  {item.imageUrl ? <img src={resolveUploadUrl(item.imageUrl)} alt="" /> : <MapPin />}
                </div>
                <div className="complaint-info">
                  <strong>{item.title}</strong>
                  <span>{item.complaintNumber} · {item.category} · {formatDate(item.createdAt)}</span>
                  <small><MapPin size={12} />{item.address}</small>
                </div>
                <StatusBadge status={item.status} />
                <ChevronRight className="row-arrow" />
              </Link>
            ))}
          </div>
        </article>

        <article className="panel activity-panel">
          <div className="panel-head">
            <div><h3>{t('latestNotifications')}</h3><p>Real-time updates on your reports</p></div>
            <Link to="/citizen/notifications">View all</Link>
          </div>
          {notifications.length === 0 ? (
            <div className="empty-state">No notifications yet.</div>
          ) : (
            notifications.map((n) => (
              <div className="activity-row" key={n.id}>
                <span className={`activity-dot ${n.isRead ? 'blue' : 'green'}`} />
                <div>
                  <strong>{n.title}</strong>
                  <p>{n.message}</p>
                  <small>{formatDateTime(n.createdAt)}</small>
                </div>
              </div>
            ))
          )}
        </article>
      </section>
    </>
  )
}

export function ReportProblem() {
  const [searchParams] = useSearchParams()
  const DRAFT_KEY = 'civiccare_complaint_draft'
  const initialCategory = searchParams.get('category') || ''
  const [imagePreview, setImagePreview] = useState('')
  const [imageFile, setImageFile] = useState(null)
  const [imageSource, setImageSource] = useState('')
  const [cameraOpen, setCameraOpen] = useState(false)
  const [departments, setDepartments] = useState([])
  const [category, setCategory] = useState(initialCategory)
  const [department, setDepartment] = useState(CATEGORY_TO_DEPARTMENT[initialCategory] || '')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [address, setAddress] = useState('')
  const [position, setPosition] = useState(null)
  const [aiResult, setAiResult] = useState(null)
  const [aiNoteInput, setAiNoteInput] = useState('')
  const [locationText, setLocationText] = useState('')
  const [locationMeta, setLocationMeta] = useState({ method: 'Not captured', accuracy: null })
  const [detecting, setDetecting] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [analyzing, setAnalyzing] = useState(false)
  const [error, setError] = useState('')
  const [draftNotice, setDraftNotice] = useState('')
  const [createdComplaint, setCreatedComplaint] = useState(null)
  const navigate = useNavigate()

  useEffect(() => {
    api.get('/citizens/departments')
      .then((res) => setDepartments(res?.data?.departments || []))
      .catch(() => {})
    if (!initialCategory) {
      try {
        const savedDraft = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null')
        if (savedDraft && (savedDraft.title || savedDraft.description || savedDraft.address)) {
          setDraftNotice('Restored your saved complaint draft.')
          if (savedDraft.category) setCategory(savedDraft.category)
          if (savedDraft.department) setDepartment(savedDraft.department)
          if (savedDraft.title) setTitle(savedDraft.title)
          if (savedDraft.description) setDescription(savedDraft.description)
          if (savedDraft.address) setAddress(savedDraft.address)
          if (savedDraft.position?.lat && savedDraft.position?.lng) setPosition(savedDraft.position)
        }
      } catch {
        // ignore invalid draft
      }
    }
  }, [initialCategory])

  useEffect(() => {
    if (createdComplaint) return
    const timer = setTimeout(() => {
      if (title || description || address || category) {
        localStorage.setItem(DRAFT_KEY, JSON.stringify({ title, category, department, description, address, position }))
      }
    }, 350)
    return () => clearTimeout(timer)
  }, [title, category, department, description, address, position, createdComplaint])

  function discardDraft() {
    localStorage.removeItem(DRAFT_KEY)
    setTitle(''); setDescription(''); setAddress(''); setCategory(''); setDepartment(''); setPosition(null)
    setLocationText(''); setLocationMeta({ method: 'Not captured', accuracy: null })
    setDraftNotice('')
  }

  function handleCategoryChange(nextCategory) {
    setCategory(nextCategory)
    const suggested = CATEGORY_TO_DEPARTMENT[nextCategory]
    if (suggested) {
      const matched = departments.find((d) => d.name.toLowerCase().includes(suggested.split(' ')[0].toLowerCase()))
      setDepartment(matched?.name || suggested)
    }
  }

  async function runAiAnalysis(contextTitle = title, contextDesc = description, fileName = '') {
    setAnalyzing(true)
    try {
      const res = await api.post('/ai/analyze', {
        title: contextTitle,
        description: contextDesc,
        filename: fileName,
      })
      const suggestion = res?.data
      if (suggestion) {
        setAiResult(suggestion)
        if (!category) handleCategoryChange(suggestion.category)
        if (!department && suggestion.department) setDepartment(suggestion.department)
        if (!description) setDescription(suggestion.description)
        if (!title) setTitle(`${suggestion.issue} near reported location`)
      }
    } catch {
      // ignore optional suggestion error
    } finally {
      setAnalyzing(false)
    }
  }

  function handleFileUpload(e) {
    const file = e.target.files?.[0]
    if (!file) return
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) {
      setError('Please upload a JPG, PNG, WEBP, or GIF image.')
      return
    }
    setError('')
    setImageFile(file)
    setImageSource('FILE_UPLOAD')
    setCameraOpen(false)
    const reader = new FileReader()
    reader.onload = () => setImagePreview(reader.result)
    reader.readAsDataURL(file)
    runAiAnalysis(title, description, file.name)
  }

  function handleCameraCapture(dataUrl, source) {
    setImagePreview(dataUrl)
    setImageFile(dataUrlToFile(dataUrl, `camera-${Date.now()}.jpg`))
    setImageSource(source)
    setCameraOpen(false)
    runAiAnalysis(title, description, 'camera-capture.jpg')
  }

  function detectGps() {
    if (!navigator.geolocation) {
      setLocationText('GPS unavailable — enter a manual location')
      setLocationMeta({ method: 'Manual', accuracy: null })
      return
    }
    setDetecting(true)
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const captured = { lat: p.coords.latitude, lng: p.coords.longitude }
        setPosition(captured)
        setLocationMeta({ method: 'GPS', accuracy: p.coords.accuracy })
        setAddress(`GPS position (${p.coords.latitude.toFixed(6)}, ${p.coords.longitude.toFixed(6)})`)
        setLocationText(`GPS location captured (approx. ${Math.round(p.coords.accuracy)} m accuracy)`)
        setDetecting(false)
        fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${captured.lat}&lon=${captured.lng}`)
          .then((r) => r.json())
          .then((data) => { if (data?.display_name) setAddress(data.display_name) })
          .catch(() => {})
      },
      () => {
        setLocationText('Location permission denied — enter a manual address')
        setLocationMeta({ method: 'Manual', accuracy: null })
        setDetecting(false)
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    )
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    if (!title.trim() || !category || description.trim().length < 10 || !address.trim()) {
      setError('Please enter a title, category, description (min 10 characters), and location address.')
      return
    }
    if (!position || !Number.isFinite(Number(position.lat)) || !Number.isFinite(Number(position.lng))) {
      setError('Please capture your GPS location or click on the map to pin the exact issue location.')
      return
    }

    setSubmitting(true)
    try {
      const formData = new FormData()
      formData.append('title', title.trim())
      formData.append('category', category)
      formData.append('description', description.trim())
      formData.append('address', address.trim())
      formData.append('lat', String(position.lat))
      formData.append('lng', String(position.lng))
      if (locationMeta.accuracy !== null) formData.append('accuracy', String(locationMeta.accuracy))
      formData.append('locationMethod', locationMeta.method)
      if (department) formData.append('department', department)
      if (imageFile) {
        formData.append('image', imageFile)
        formData.append('imageSource', imageSource || 'FILE_UPLOAD')
      }
      if (aiResult) {
        formData.append('aiSuggestion', aiResult.issue || '')
        formData.append('aiCategory', aiResult.category || '')
        formData.append('aiDepartment', aiResult.department || '')
      }

      const res = await api.postForm('/complaints', formData)
      localStorage.removeItem(DRAFT_KEY)
      setCreatedComplaint(res.data.complaint)
    } catch (err) {
      setError(err.message || 'Failed to submit complaint.')
    } finally {
      setSubmitting(false)
    }
  }

  if (createdComplaint) {
    return (
      <div className="success-view">
        <div className="success-icon"><CheckCircle2 /></div>
        <span>COMPLAINT SUBMITTED</span>
        <h1>Your complaint has been registered</h1>
        <p>Our municipal team will review it and keep you informed.</p>
        <div className="complaint-id">
          <small>Complaint ID</small>
          <strong>{createdComplaint.complaintNumber}</strong>
        </div>
        <div className="success-actions">
          <button
            className="btn btn-primary"
            onClick={() => navigate(`/citizen/track/${createdComplaint.complaintNumber}`)}
          >
            Track Complaint
          </button>
          <button className="btn btn-outline" onClick={() => navigate('/citizen/dashboard')}>
            Go to Dashboard
          </button>
        </div>
      </div>
    )
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <small>NEW COMPLAINT</small>
          <h1>Report a civic problem</h1>
          <p>Upload a photo and capture GPS location. We’ll route it to the right municipal department.</p>
        </div>
      </div>
      {draftNotice && (
        <div className="form-success" style={{ marginBottom: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <span>{draftNotice}</span>
          <button type="button" className="btn btn-outline" style={{ height: 32, fontSize: 11 }} onClick={discardDraft}>Discard Draft</button>
        </div>
      )}
      {error && <div className="form-error" style={{ marginBottom: 16 }}>{error}</div>}
      <form className="report-layout" onSubmit={handleSubmit}>
        <div className="report-main">
          <section className="panel form-section">
            <div className="section-number">1</div>
            <div className="form-section-content">
              <div className="panel-head">
                <div><h3>Add a photograph</h3><p>Original evidence is preserved for municipal verification.</p></div>
                <span className="demo-chip">Optional</span>
              </div>
              {!imagePreview && !cameraOpen ? (
                <div className="upload-zone">
                  <div className="upload-icon"><ImageIcon /></div>
                  <h4>Upload or capture a problem photograph</h4>
                  <p>JPG, PNG or WEBP · Maximum 10 MB</p>
                  <div>
                    <button type="button" className="btn btn-primary" onClick={() => setCameraOpen(true)}>
                      <Camera size={17} />Capture Using Camera
                    </button>
                    <label className="btn btn-outline">
                      <Upload size={17} />Upload Existing Image
                      <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={handleFileUpload} />
                    </label>
                  </div>
                </div>
              ) : cameraOpen ? (
                <CameraCapture onCapture={handleCameraCapture} onCancel={() => setCameraOpen(false)} />
              ) : (
                <div className="image-preview">
                  <img src={imagePreview} alt="Complaint preview" />
                  <div className="image-source">{imageSource === 'CAMERA_CAPTURE' ? 'Camera capture' : 'File upload'}</div>
                  <button type="button" onClick={() => { setImagePreview(''); setImageFile(null); setImageSource(''); setAiResult(null) }}>
                    <X size={16} />Remove
                  </button>
                </div>
              )}

              {imagePreview && (
                <div className="ai-analyze">
                  <div>
                    <Sparkles />
                    <span>
                      <strong>AI Complaint Suggestion</strong>
                      <small>Demo mode — rule-based suggestion from context (no vision model connected)</small>
                    </span>
                  </div>
                  <button type="button" className="btn btn-outline" disabled={analyzing} onClick={() => runAiAnalysis(title, description, imageFile?.name || '')}>
                    {analyzing ? 'Analyzing…' : 'Analyze'}
                  </button>
                </div>
              )}

              {aiResult && (
                <div className="ai-result">
                  <div className="ai-result-head">
                    <span><Sparkles size={14} /> {aiResult.demo ? 'Demo AI suggestion' : 'AI suggestion'}</span>
                  </div>
                  <div><small>DETECTED ISSUE</small><b>{aiResult.issue}</b></div>
                  <div className="ai-routing">
                    <span><small>SUGGESTED CATEGORY</small><b>{aiResult.category}</b></span>
                    <span><small>SUGGESTED DEPARTMENT</small><b>{aiResult.department}</b></span>
                    <span><small>SUGGESTED PRIORITY</small><b>{aiResult.priority}</b></span>
                  </div>
                  <p>{aiResult.description}</p>
                </div>
              )}

              <label>
                Department
                <select value={department} onChange={(e) => setDepartment(e.target.value)}>
                  <option value="">Auto-assign / Select department</option>
                  {departments.map((d) => <option key={d.id} value={d.name}>{d.name}</option>)}
                </select>
              </label>
            </div>
          </section>

          <section className="panel form-section">
            <div className="section-number">2</div>
            <div className="form-section-content">
              <div className="panel-head"><div><h3>Problem details</h3><p>Review and edit details before submitting.</p></div></div>
              <label>
                Complaint Title
                <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Large pothole near the main junction" required />
              </label>
              <div className="form-row-two">
                <label>
                  Problem Category
                  <select value={category} onChange={(e) => handleCategoryChange(e.target.value)} required>
                    <option value="">Select a category</option>
                    {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </label>
                <div className="field-info-note">
                  <small>Priority Assessment</small>
                  <p>Official priority is assigned by municipal administrators during triage.</p>
                </div>
              </div>
              <label>
                Problem Description
                <textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Describe what happened and any safety concerns…" required />
                <small>{description.length} characters (min 10)</small>
              </label>
              <div className="assistant">
                <label>
                  AI Smart Complaint Helper
                  <input
                    value={aiNoteInput}
                    onChange={(e) => setAiNoteInput(e.target.value)}
                    placeholder="Briefly describe e.g. 'garbage overflow near school'"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        runAiAnalysis(aiNoteInput || title, aiNoteInput || description)
                      }
                    }}
                  />
                </label>
                <button type="button" onClick={() => runAiAnalysis(aiNoteInput || title, aiNoteInput || description)}>
                  <Sparkles size={15} />Suggest Details (Demo AI)
                </button>
              </div>
            </div>
          </section>
        </div>

        <aside className="report-side">
          <section className="panel location-panel">
            <div className="panel-head"><div><h3>Location</h3><p>Capture GPS or click on the map to place a pin.</p></div></div>
            <button type="button" className="locate-button" onClick={detectGps}>
              <LocateFixed size={18} />{detecting ? 'Capturing GPS…' : 'CAPTURE CURRENT LOCATION'}
            </button>
            {locationText && <span className="location-status"><CheckCircle2 size={14} />{locationText}</span>}
            <MapPicker
              position={position}
              setPosition={(p) => {
                setPosition(p)
                setLocationMeta((m) => ({
                  accuracy: null,
                  method: m.method === 'GPS' ? 'GPS - adjusted manually' : 'Manual pin (approximate)',
                }))
                setLocationText('Manual pin selected on map.')
              }}
              interactive
            />
            <label>
              Address / Landmark
              <textarea
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Street, landmark or area"
                required
              />
              <small>
                {position
                  ? `Lat ${Number(position.lat).toFixed(6)}, Long ${Number(position.lng).toFixed(6)}`
                  : 'No location pinned yet — click Capture Current Location or tap the map.'}
              </small>
              <div className="gps-meta">
                <span>Location source: <b>{locationMeta.method}</b></span>
                {locationMeta.accuracy !== null && <span>Accuracy: <b>±{Math.round(locationMeta.accuracy)} m</b></span>}
              </div>
            </label>
          </section>
          <button className="btn btn-primary submit-complaint" type="submit" disabled={submitting}>
            {submitting ? 'Submitting…' : 'Submit Complaint'}<ArrowRight size={18} />
          </button>
        </aside>
      </form>
    </>
  )
}

export function ComplaintsList() {
  const [searchParams] = useSearchParams()
  const [complaints, setComplaints] = useState([])
  const [departments, setDepartments] = useState([])
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 })
  const [query, setQuery] = useState(searchParams.get('query') || '')
  const [status, setStatus] = useState('ALL')
  const [category, setCategory] = useState('ALL')
  const [department, setDepartment] = useState('ALL')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [sort, setSort] = useState('createdAt_desc')
  const [viewMode, setViewMode] = useState('table')
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api.get('/citizens/departments').then((r) => setDepartments(r?.data?.departments || [])).catch(() => {})
  }, [])

  useEffect(() => {
    let active = true
    setLoading(true)
    const params = new URLSearchParams({
      page: String(page),
      limit: '9',
      sort,
      ...(query ? { query } : {}),
      ...(status !== 'ALL' ? { status } : {}),
      ...(category !== 'ALL' ? { category } : {}),
      ...(department !== 'ALL' ? { department } : {}),
      ...(startDate ? { startDate } : {}),
      ...(endDate ? { endDate } : {}),
    })
    api.get(`/complaints/my?${params.toString()}`)
      .then((res) => {
        if (!active) return
        setComplaints(res?.data?.complaints || [])
        setPagination(res?.data?.pagination || { page: 1, pages: 1, total: 0 })
      })
      .catch(() => {})
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [page, query, status, category, department, startDate, endDate, sort])

  return (
    <>
      <div className="page-heading">
        <div>
          <small>MY COMPLAINTS</small>
          <h1>{t('myComplaints')}</h1>
          <p>Search, filter, sort, and manage all your submitted civic reports.</p>
        </div>
        <div className="view-toggle">
          <button type="button" className={`btn ${viewMode === 'table' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setViewMode('table')}>
            <List size={16} /> Table
          </button>
          <button type="button" className={`btn ${viewMode === 'grid' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setViewMode('grid')}>
            <LayoutGrid size={16} /> Grid
          </button>
        </div>
      </div>

      <section className="panel list-panel">
        <div className="list-toolbar filter-wrap">
          <div className="search-box">
            <Search />
            <input
              value={query}
              onChange={(e) => { setQuery(e.target.value); setPage(1) }}
              placeholder="Search Complaint ID, title or address"
            />
          </div>
          <select value={category} onChange={(e) => { setCategory(e.target.value); setPage(1) }}>
            <option value="ALL">All Categories</option>
            {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1) }}>
            <option value="ALL">All Statuses</option>
            <option value="PENDING">Pending</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="RESOLVED">Resolved</option>
            <option value="REJECTED">Rejected</option>
          </select>
          <select value={department} onChange={(e) => { setDepartment(e.target.value); setPage(1) }}>
            <option value="ALL">All Departments</option>
            {departments.map((d) => <option key={d.id} value={d.name}>{d.name}</option>)}
          </select>
          <input type="date" className="date-filter" value={startDate} onChange={(e) => { setStartDate(e.target.value); setPage(1) }} title="From date" />
          <input type="date" className="date-filter" value={endDate} onChange={(e) => { setEndDate(e.target.value); setPage(1) }} title="To date" />
          <select value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="createdAt_desc">Newest first</option>
            <option value="createdAt_asc">Oldest first</option>
            <option value="priority_desc">Highest priority</option>
          </select>
        </div>

        {loading ? (
          <div className="empty-state">Loading complaints…</div>
        ) : complaints.length === 0 ? (
          <div className="empty-state">No complaints match your filters.</div>
        ) : viewMode === 'grid' ? (
          <div className="complaints-grid">
            {complaints.map((item) => (
              <article className="complaint-card" key={item.id}>
                <div className="complaint-card-img">
                  {item.imageUrl ? <img src={resolveUploadUrl(item.imageUrl)} alt={item.title} /> : <div className="placeholder-photo"><Camera /><span>No photo</span></div>}
                  <StatusBadge status={item.status} />
                </div>
                <div className="complaint-card-body">
                  <small className="card-id">{item.complaintNumber} · {item.category}</small>
                  <h3>{item.title}</h3>
                  <p className="card-loc"><MapPin size={13} /> {item.address}</p>
                  <div className="card-meta">
                    <span>Dept: <b>{item.department?.name || 'Pending'}</b></span>
                    <span>Date: <b>{formatDate(item.createdAt)}</b></span>
                  </div>
                  <p className="card-remarks">{item.remarks || 'Awaiting update'}</p>
                  <Link className="btn btn-outline" style={{ width: '100%', marginTop: 8 }} to={`/citizen/track/${item.complaintNumber}`}>
                    View Details <ChevronRight size={15} />
                  </Link>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="full-list">
            {complaints.map((item) => (
              <Link className="complaint-row" to={`/citizen/track/${item.complaintNumber}`} key={item.id}>
                <div className="complaint-thumb">
                  {item.imageUrl ? <img src={resolveUploadUrl(item.imageUrl)} alt="" /> : <MapPin />}
                </div>
                <div className="complaint-info">
                  <strong>{item.title}</strong>
                  <span>{item.complaintNumber} · {item.category} · {item.department?.name || 'Awaiting assignment'}</span>
                  <small><MapPin size={12} />{item.address} {item.remarks ? `· ${item.remarks.slice(0, 60)}` : ''}</small>
                </div>
                <div className="list-date"><small>Submitted</small><strong>{formatDate(item.createdAt)}</strong></div>
                <StatusBadge status={item.status} />
                <ChevronRight className="row-arrow" />
              </Link>
            ))}
          </div>
        )}

        {pagination.pages > 1 && (
          <div className="pagination-bar">
            <span>Showing page {pagination.page} of {pagination.pages} ({pagination.total} total)</span>
            <div className="pagination-btns">
              <button type="button" className="btn btn-outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</button>
              <button type="button" className="btn btn-outline" disabled={page >= pagination.pages} onClick={() => setPage((p) => p + 1)}>Next</button>
            </div>
          </div>
        )}
      </section>
    </>
  )
}

export function TrackComplaint() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [query, setQuery] = useState(id || '')
  const [complaint, setComplaint] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [rating, setRating] = useState(5)
  const [feedbackText, setFeedbackText] = useState('')
  const [isSatisfied, setIsSatisfied] = useState(true)
  const [fbSubmitting, setFbSubmitting] = useState(false)
  const [fbMsg, setFbMsg] = useState('')
  const [cancelling, setCancelling] = useState(false)
  const [confirmCancel, setConfirmCancel] = useState(false)

  async function loadComplaint(targetId) {
    setLoading(true)
    setError('')
    try {
      if (targetId) {
        const res = await api.get(`/complaints/${encodeURIComponent(targetId)}`)
        setComplaint(res?.data?.complaint || null)
      } else {
        const res = await api.get('/complaints/my?limit=1')
        const first = res?.data?.complaints?.[0]
        if (first) {
          const detail = await api.get(`/complaints/${first.id}`)
          setComplaint(detail?.data?.complaint || null)
          setQuery(first.complaintNumber)
        } else {
          setComplaint(null)
        }
      }
    } catch (err) {
      setComplaint(null)
      setError(err.message || 'Complaint not found.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadComplaint(id)
  }, [id])

  function handleSearch(e) {
    e.preventDefault()
    if (!query.trim()) return
    navigate(`/citizen/track/${encodeURIComponent(query.trim())}`)
  }

  async function submitFeedback(e) {
    e.preventDefault()
    if (!complaint) return
    setFbSubmitting(true)
    setFbMsg('')
    try {
      const res = await api.post('/feedback', {
        complaintId: complaint.id,
        rating,
        feedback: feedbackText,
        isSatisfied,
      })
      setComplaint((prev) => ({ ...prev, feedback: res.data.feedback }))
      setFbMsg('Thank you! Your feedback has been saved.')
    } catch (err) {
      setFbMsg(err.message || 'Unable to submit feedback.')
    } finally {
      setFbSubmitting(false)
    }
  }

  async function cancelComplaint() {
    if (!complaint) return
    setCancelling(true)
    try {
      await api.post(`/complaints/${complaint.id}/cancel`, {})
      setConfirmCancel(false)
      await loadComplaint(complaint.complaintNumber)
    } catch (err) {
      setError(err.message || 'Unable to cancel complaint.')
    } finally {
      setCancelling(false)
    }
  }

  const isPendingVerification = Boolean(
    complaint?.pendingVerification ||
    (complaint?.status === 'IN_PROGRESS' && complaint?.resolutionSubmittedAt && !complaint?.verifiedAt)
  )
  const isVerifiedResolved = Boolean(complaint?.status === 'RESOLVED' && complaint?.verifiedAt)

  const timelineSteps = ['Submitted', 'Work in progress', 'Pending verification', 'Verified resolved', 'Citizen feedback']
  const statusIdx = !complaint ? 0
    : complaint.feedback ? 4
    : isVerifiedResolved ? 3
    : isPendingVerification ? 2
    : complaint.status === 'IN_PROGRESS' ? 1
    : 0
  const hasValidCoordinates = Number.isFinite(Number(complaint?.lat)) &&
    Number.isFinite(Number(complaint?.lng)) && complaint?.lat !== null && complaint?.lng !== null

  return (
    <>
      <div className="page-heading">
        <div>
          <small>COMPLAINT DETAILS &amp; TRACKING</small>
          <h1>{t('trackComplaint')}</h1>
          <p>Follow live status updates, officer remarks, verified resolution evidence, and submit feedback.</p>
        </div>
      </div>

      <form className="track-search" onSubmit={handleSearch}>
        <Search />
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Enter Complaint ID (e.g. CC-2026-1048)" />
        <button className="btn btn-primary" type="submit">Track</button>
      </form>

      {loading ? (
        <div className="panel empty-state">Loading complaint details…</div>
      ) : error || !complaint ? (
        <div className="panel empty-state">{error || 'No complaint found.'}</div>
      ) : (
        <div className="track-layout">
          <section className="panel tracking-detail">
            <div className="track-head">
              <div>
                <span>{complaint.complaintNumber}</span>
                <h2>{complaint.title}</h2>
                <p><MapPin size={14} />{complaint.address}</p>
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <PriorityBadge priority={complaint.priority} />
                <StatusBadge status={complaint.status} pendingVerification={isPendingVerification} />
                {complaint.status === 'PENDING' && !complaint.assignedOfficerId && !confirmCancel && (
                  <button type="button" className="btn btn-outline" style={{ height: 32, fontSize: 11, color: '#b93838', borderColor: '#f2c6c2' }} onClick={() => setConfirmCancel(true)}>
                    Cancel Complaint
                  </button>
                )}
                {confirmCancel && (
                  <div className="inline-confirm" role="group" aria-label="Confirm complaint cancellation">
                    <span>Withdraw complaint?</span>
                    <button type="button" className="btn btn-outline danger" disabled={cancelling} onClick={cancelComplaint}>
                      {cancelling ? 'Cancelling…' : 'Confirm'}
                    </button>
                    <button type="button" className="btn btn-outline" disabled={cancelling} onClick={() => setConfirmCancel(false)}>
                      Keep
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="track-photo">
              {complaint.imageUrl ? (
                <AuthImage src={complaint.imageUrl} alt={complaint.title} />
              ) : (
                <div className="placeholder-photo"><Camera /><span>No original photograph submitted</span></div>
              )}
            </div>

            {isPendingVerification && (
              <div className="verification-pending-banner" role="status">
                <Clock3 size={18} />
                <div>
                  <strong>Awaiting administrator verification</strong>
                  <span>The assigned officer submitted completion evidence on {formatDateTime(complaint.resolutionSubmittedAt)}. An administrator must approve it before the complaint is officially Resolved.</span>
                </div>
              </div>
            )}

            {complaint.status === 'REJECTED' ? (
              <div className="tracking-rejected">
                <AlertCircle size={18} />
                <div><strong>Complaint rejected</strong><span>{complaint.remarks || 'Please contact the department for more information.'}</span></div>
              </div>
            ) : (
              <div className="timeline" aria-label="Complaint progress">
                {timelineSteps.map((label, i) => (
                  <div className={`timeline-step ${i <= statusIdx ? 'done' : ''} ${i === statusIdx ? 'current' : ''}`} key={label}>
                    <div className="timeline-dot">{i <= statusIdx ? <CheckCircle2 /> : <span>{i + 1}</span>}</div>
                    <strong>{label}</strong>
                  </div>
                ))}
              </div>
            )}

            <div className="track-info-grid">
              <div><small>Category</small><strong>{complaint.category}</strong></div>
              <div><small>Submitted</small><strong>{formatDateTime(complaint.createdAt)}</strong></div>
              <div><small>Department</small><strong>{complaint.department?.name || 'Awaiting assignment'}</strong></div>
              <div><small>Department Contact</small><strong>{complaint.department?.contactEmail || 'support@civiccare.in'} {complaint.department?.contactPhone ? `· ${complaint.department.contactPhone}` : ''}</strong></div>
              <div><small>Assigned Officer</small><strong>{complaint.assignedOfficer ? `${complaint.assignedOfficer.name}${complaint.assignedOfficer.officerProfile?.designation ? ` (${complaint.assignedOfficer.officerProfile.designation})` : ''}` : 'Not assigned yet'}</strong></div>
              <div><small>GPS Coordinates</small><strong>{hasValidCoordinates ? `${Number(complaint.lat).toFixed(6)}, ${Number(complaint.lng).toFixed(6)}${complaint.accuracy ? ` (±${Math.round(complaint.accuracy)} m)` : ''}` : 'Coordinates not available'}</strong></div>
              <div><small>Admin Remarks</small><strong>{complaint.remarks || '—'}</strong></div>
              <div><small>Officer Field Remarks</small><strong>{complaint.officerRemarks || complaint.inspectionRemarks || '—'}</strong></div>
            </div>

            <div className="detail-description">
              <h4>Complaint Description</h4>
              <p>{complaint.description}</p>
            </div>

            {(isVerifiedResolved || isPendingVerification) && (
              <div className="resolution-box">
                <h3><CheckCircle2 size={18} /> {isVerifiedResolved ? 'Verified Resolution Report' : 'Submitted Resolution Report (Pending Review)'}</h3>
                <p>{complaint.resolutionReport || complaint.resolutionReportDetail?.description || 'Resolution report submitted.'}</p>
                <div className="resolution-photos-grid">
                  {(complaint.resolutionImage || complaint.resolutionReportDetail?.imageUrl) && (
                    <div>
                      <small>Resolution Photograph</small>
                      <AuthImage src={complaint.resolutionImage || complaint.resolutionReportDetail?.imageUrl} alt="Resolution" />
                    </div>
                  )}
                  {complaint.resolutionReportDetail?.beforeImageUrl && (
                    <div>
                      <small>Before Work</small>
                      <AuthImage src={complaint.resolutionReportDetail.beforeImageUrl} alt="Before" />
                    </div>
                  )}
                  {complaint.resolutionReportDetail?.afterImageUrl && (
                    <div>
                      <small>After Work</small>
                      <AuthImage src={complaint.resolutionReportDetail.afterImageUrl} alt="After" />
                    </div>
                  )}
                </div>
                {complaint.resolutionSubmittedAt && (
                  <small className="note">Submitted on {formatDateTime(complaint.resolutionSubmittedAt)}{complaint.verifiedAt ? ` · Verified on ${formatDateTime(complaint.verifiedAt)}` : ''}</small>
                )}
              </div>
            )}

            {complaint.statusHistory?.length > 0 && (
              <div className="history-box">
                <h4>Status Timeline History</h4>
                {complaint.statusHistory.map((h) => (
                  <div className="history-item" key={h.id}>
                    <StatusBadge status={h.status} />
                    <div>
                      <strong>{h.remarks || formatStatus(h.status)}</strong>
                      <small>{formatDateTime(h.createdAt)}{h.changer?.name ? ` · ${h.changer.name}` : ''}</small>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {isVerifiedResolved && (
              <div className="feedback-box">
                <h3>Citizen Feedback</h3>
                {complaint.feedback ? (
                  <div className="feedback-submitted">
                    <div className="stars-display">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <Star key={n} size={18} fill={n <= complaint.feedback.rating ? '#f5a623' : 'none'} color="#f5a623" />
                      ))}
                      <span>{complaint.feedback.rating} / 5 · {complaint.feedback.isSatisfied ? 'Satisfied' : 'Reported Unsatisfactory'}</span>
                    </div>
                    {complaint.feedback.feedback && <p>{complaint.feedback.feedback}</p>}
                  </div>
                ) : (
                  <form onSubmit={submitFeedback} className="feedback-form">
                    <div className="stars-picker">
                      <span>Rating:</span>
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button type="button" key={n} onClick={() => setRating(n)} aria-label={`Rate ${n} stars`}>
                          <Star size={22} fill={n <= rating ? '#f5a623' : 'none'} color="#f5a623" />
                        </button>
                      ))}
                    </div>
                    <label className="checkbox-row">
                      <input type="checkbox" checked={!isSatisfied} onChange={(e) => setIsSatisfied(!e.target.checked)} />
                      Report an unsatisfactory resolution to municipal administrators
                    </label>
                    <textarea
                      value={feedbackText}
                      onChange={(e) => setFeedbackText(e.target.value)}
                      placeholder="Share your feedback about the resolution quality…"
                    />
                    {fbMsg && <p className="note">{fbMsg}</p>}
                    <button type="submit" className="btn btn-primary" disabled={fbSubmitting}>
                      {fbSubmitting ? 'Submitting…' : 'Submit Feedback'}
                    </button>
                  </form>
                )}
              </div>
            )}
          </section>

          <aside className="panel track-map">
            <h3>Complaint location</h3>
            {hasValidCoordinates ? (
              <MapPicker
                position={{ lat: Number(complaint.lat), lng: Number(complaint.lng) }}
                secondaryPosition={Number.isFinite(Number(complaint.resolutionLocationLat)) && Number.isFinite(Number(complaint.resolutionLocationLng)) && complaint.resolutionLocationLat !== null && complaint.resolutionLocationLng !== null
                  ? { lat: Number(complaint.resolutionLocationLat), lng: Number(complaint.resolutionLocationLng) } : null}
                status={complaint.status}
              />
            ) : (
              <div className="tracking-map-empty"><MapPin size={24} /><strong>Location unavailable</strong><span>No valid GPS coordinates were saved for this complaint.</span></div>
            )}
            <div className="location-address">
              <MapPin />
              <div><small>Reported location ({complaint.locationMethod || 'Recorded'})</small><strong>{complaint.address}</strong></div>
            </div>
            {complaint.department && (
              <div className="dept-contact-card">
                <h4><Building2 size={15} /> {complaint.department.name}</h4>
                {complaint.department.head && <p>Head: {complaint.department.head}</p>}
                {complaint.department.contactEmail && <p><Mail size={13} /> {complaint.department.contactEmail}</p>}
                {complaint.department.contactPhone && <p><Phone size={13} /> {complaint.department.contactPhone}</p>}
              </div>
            )}
          </aside>
        </div>
      )}
    </>
  )
}

export function NotificationsPage() {
  const [notifications, setNotifications] = useState([])
  const [loading, setLoading] = useState(true)

  async function load() {
    setLoading(true)
    try {
      const res = await api.get('/notifications')
      setNotifications(res?.data?.notifications || [])
    } catch {
      // ignore
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  async function markOne(id) {
    await api.put(`/notifications/${id}/read`, {}).catch(() => {})
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)))
  }

  async function markAll() {
    await api.put('/notifications/read-all', {}).catch(() => {})
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })))
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <small>NOTIFICATIONS</small>
          <h1>{t('notifications')}</h1>
          <p>Stay informed about complaint assignments, field updates, and resolutions.</p>
        </div>
        <button className="btn btn-outline" onClick={markAll}><Check size={16} />Mark all as read</button>
      </div>
      <section className="panel notification-list">
        {loading ? (
          <div className="empty-state">Loading notifications…</div>
        ) : notifications.length === 0 ? (
          <div className="empty-state">You have no notifications yet.</div>
        ) : (
          notifications.map((n) => (
            <div className={`notification-row ${n.isRead ? 'read' : 'unread'}`} key={n.id} onClick={() => !n.isRead && markOne(n.id)}>
              <div className={`metric-icon ${n.isRead ? 'blue' : 'green'}`}>
                {n.type?.includes('RESOLVED') ? <CheckCircle2 /> : n.type?.includes('ALERT') ? <AlertCircle /> : <Bell />}
              </div>
              <div>
                <strong>{n.title}</strong>
                <p>{n.message}</p>
                <small>{formatDateTime(n.createdAt)}</small>
              </div>
              {!n.isRead && <b title="Unread" />}
            </div>
          ))
        )}
      </section>
    </>
  )
}

export function NearbyIssuesPage() {
  const [overview, setOverview] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api.get('/public/overview')
      .then((res) => setOverview(res?.data || null))
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  return (
    <PublicIssuesExplorer
      issues={overview?.publicIssues || []}
      recentResolutions={overview?.recentResolutions || []}
      loading={loading}
      title="Nearby Public Issues"
      subtitle="Browse privacy-safe public reports across the city before submitting a duplicate complaint."
    />
  )
}
