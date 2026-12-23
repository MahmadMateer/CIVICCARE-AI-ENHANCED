import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet'
import {
  AlertTriangle, Building2, Camera, CheckCircle2, ChevronRight, Clock3,
  Eye, FileText, Map as MapIcon, MapPin, Search, ShieldCheck, Sparkles,
  Star, TrendingUp, Users, X, XCircle
} from 'lucide-react'
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis
} from 'recharts'
import { api, resolveUploadUrl } from '../api.js'
import {
  AuthImage, MapPicker, PriorityBadge, StatusBadge, formatDate, formatDateTime, markerIcon, sanitizeCsvCell
} from '../components/SharedUI.jsx'

const COLORS = ['#173764', '#20a878', '#f5a623', '#7666d6', '#557da9', '#d9534f']

export function AdminDashboard() {
  const navigate = useNavigate()
  const [stats, setStats] = useState(null)
  const [analytics, setAnalytics] = useState(null)
  const [recent, setRecent] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)

  useEffect(() => {
    let active = true
    setLoading(true)
    setLoadError('')
    Promise.all([
      api.get('/admin/dashboard-stats'),
      api.get('/system/analytics'),
      api.get('/admin/complaints?limit=5'),
    ])
      .then(([sRes, aRes, cRes]) => {
        if (!active) return
        setStats(sRes?.data?.stats || {})
        setAnalytics(aRes?.data || {})
        setRecent(cRes?.data?.complaints || [])
      })
      .catch((error) => {
        if (active) setLoadError(error?.message || 'Unable to load administration data. Check that the backend is running and try again.')
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [refreshKey])

  const cards = [
    ['Total Citizens', stats?.totalCitizens ?? 0, Users, 'blue'],
    ['Total Officers', stats?.totalOfficers ?? 0, ShieldCheck, 'purple'],
    ['Departments', stats?.totalDepartments ?? 0, Building2, 'blue'],
    ['Total Complaints', stats?.totalComplaints ?? 0, FileText, 'blue'],
    ['Pending', stats?.pending ?? 0, Clock3, 'amber'],
    ['Assigned Active', stats?.assigned ?? 0, Building2, 'purple'],
    ['In Progress', stats?.inProgress ?? 0, TrendingUp, 'purple'],
    ['Pending Verification', stats?.pendingVerification ?? 0, Clock3, 'amber'],
    ['Resolved', stats?.resolved ?? 0, CheckCircle2, 'green'],
    ['Avg Resolution (Days)', stats?.avgResolutionTime ?? 0, AlertTriangle, 'green'],
  ]

  const monthlyTrend = analytics?.monthlyTrend || []
  const categoryData = analytics?.categoryComplaints || []

  return (
    <>
      <div className="page-heading">
        <div>
          <small>MUNICIPAL COMMAND CENTRE</small>
          <h1>Administration Overview</h1>
          <p>Real-time civic complaint metrics, department workload, and resolution performance.</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn btn-outline" onClick={() => navigate('/admin/analytics')}>Full Analytics</button>
          <button className="btn btn-primary" onClick={() => navigate('/admin/map')}><MapIcon size={18} />Open Map View</button>
        </div>
      </div>

      {loadError && (
        <div className="admin-load-error" role="alert">
          <div><strong>Dashboard data could not be loaded.</strong><span>{loadError}</span></div>
          <button className="btn btn-outline" onClick={() => setRefreshKey((key) => key + 1)}>Try again</button>
        </div>
      )}

      <section className="admin-metrics overview-nine">
        {cards.map(([label, value, Icon, color]) => (
          <article className="metric-card" key={label}>
            <div className={`metric-icon ${color}`}><Icon /></div>
            <div><span>{label}</span><strong>{loading ? '—' : value}</strong></div>
          </article>
        ))}
      </section>

      <section className="admin-chart-grid">
        <article className="panel chart-panel">
          <div className="panel-head">
            <div><h3>Monthly complaint trends</h3><p>Actual database submissions by month</p></div>
            {analytics?.resolutionPercentage !== undefined && (
              <span className="trend-up">{analytics.resolutionPercentage}% Resolved</span>
            )}
          </div>
          {monthlyTrend.length ? (
            <ResponsiveContainer width="100%" height={220}>
              <AreaChart data={monthlyTrend}>
                <defs>
                  <linearGradient id="areaAdm" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#173764" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="#173764" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="name" />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Area type="monotone" dataKey="value" stroke="#173764" strokeWidth={3} fill="url(#areaAdm)" />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <div className="chart-empty">No monthly trend data recorded yet.</div>
          )}
        </article>

        <article className="panel chart-panel">
          <div className="panel-head"><div><h3>Category-wise analysis</h3><p>Complaints grouped by category</p></div></div>
          {categoryData.length ? (
            <div className="pie-wrap">
              <ResponsiveContainer width="55%" height={210}>
                <PieChart>
                  <Pie data={categoryData} dataKey="value" innerRadius={50} outerRadius={76} paddingAngle={3}>
                    {categoryData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
              <div className="pie-legend">
                {categoryData.map((c, i) => (
                  <div key={c.name}>
                    <i style={{ background: COLORS[i % COLORS.length] }} />
                    <span>{c.name}</span>
                    <strong>{c.value}</strong>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="chart-empty">No category data yet.</div>
          )}
        </article>
      </section>

      <section className="panel recent-panel admin-recent">
        <div className="panel-head">
          <div><h3>Recent complaints</h3><p>Latest citizen reports requiring review or verification</p></div>
          <Link to="/admin/complaints">View all complaints</Link>
        </div>
        <div className="complaint-list">
          {recent.length === 0 ? (
            <div className="empty-state">No complaints in database yet.</div>
          ) : (
            recent.map((item) => (
              <Link className="complaint-row" to={`/admin/complaint/${item.id}`} key={item.id}>
                <div className="complaint-thumb">
                  {item.imageUrl ? <AuthImage src={item.imageUrl} alt="" /> : <MapPin />}
                </div>
                <div className="complaint-info">
                  <strong>{item.title}</strong>
                  <span>{item.complaintNumber} · {item.category} · {item.citizen?.name || 'Citizen'}</span>
                  <small><MapPin size={12} />{item.address}</small>
                </div>
                <PriorityBadge priority={item.priority} />
                <StatusBadge status={item.status} pendingVerification={Boolean(item.pendingVerification)} />
                <ChevronRight className="row-arrow" />
              </Link>
            ))
          )}
        </div>
      </section>
    </>
  )
}

export function AdminAnalyticsPage() {
  const [data, setData] = useState(null)
  const [feedback, setFeedback] = useState([])
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    setLoading(true)
    const params = new URLSearchParams({
      ...(startDate ? { startDate } : {}),
      ...(endDate ? { endDate } : {}),
    })
    Promise.all([api.get(`/system/analytics?${params.toString()}`), api.get('/feedback')])
      .then(([aRes, fRes]) => {
        if (!active) return
        setData(aRes?.data || {})
        setFeedback(fRes?.data?.feedback || [])
      })
      .catch(() => {})
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [startDate, endDate])

  function exportCsv() {
    if (!data) return
    const rows = [
      ['Metric', 'Value'],
      ['Total Complaints', data.totalComplaints ?? 0],
      ['Resolution Rate (%)', data.resolutionPercentage ?? 0],
      ['Avg Resolution (Days)', data.avgResolutionTime ?? 0],
      ['Avg Rating', data.avgRating ?? 0],
      ['Total Citizens', data.totalCitizens ?? 0],
      ['Total Officers', data.totalOfficers ?? 0],
      ['Total Departments', data.totalDepartments ?? 0],
      [],
      ['Department', 'Complaints'],
      ...(data.departmentComplaints || []).map((d) => [d.fullName || d.name, d.value]),
      [],
      ['Officer', 'Department', 'Assigned', 'Resolved', 'Completion Rate (%)'],
      ...(data.officerPerformance || []).map((o) => [o.name, o.department, o.assigned, o.resolved, o.completionRate]),
    ]
    const csv = rows.map((r) => r.map((v) => sanitizeCsvCell(v)).join(',')).join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `civiccare-analytics-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  if (loading) return <div className="panel empty-state">Loading live database analytics…</div>

  return (
    <>
      <div className="page-heading">
        <div>
          <small>MUNICIPAL ANALYTICS</small>
          <h1>Performance &amp; Trend Intelligence</h1>
          <p>All metrics and charts below are computed directly from PostgreSQL records.</p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <input type="date" className="date-filter" value={startDate} onChange={(e) => setStartDate(e.target.value)} title="Start date" />
          <input type="date" className="date-filter" value={endDate} onChange={(e) => setEndDate(e.target.value)} title="End date" />
          <button type="button" className="btn btn-primary" onClick={exportCsv}>Export CSV Report</button>
        </div>
      </div>

      <section className="admin-metrics">
        <article className="metric-card"><div className="metric-icon green"><CheckCircle2 /></div><div><span>Resolution Rate</span><strong>{data?.resolutionPercentage ?? 0}%</strong></div></article>
        <article className="metric-card"><div className="metric-icon blue"><Clock3 /></div><div><span>Avg Resolution</span><strong>{data?.avgResolutionTime ?? 0} days</strong></div></article>
        <article className="metric-card"><div className="metric-icon amber"><Star /></div><div><span>Avg Citizen Rating</span><strong>{data?.avgRating ?? 0} / 5</strong></div></article>
        <article className="metric-card"><div className="metric-icon purple"><FileText /></div><div><span>Feedback Received</span><strong>{data?.feedbackCount ?? 0}</strong></div></article>
        <article className="metric-card"><div className="metric-icon blue"><Building2 /></div><div><span>Departments</span><strong>{data?.totalDepartments ?? 0}</strong></div></article>
      </section>

      <section className="admin-chart-grid">
        <article className="panel chart-panel">
          <div className="panel-head"><div><h3>Monthly complaint trends</h3><p>Total submitted complaints per month</p></div></div>
          <ResponsiveContainer width="100%" height={220}>
            <AreaChart data={data?.monthlyTrend || []}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="name" /><YAxis allowDecimals={false} /><Tooltip />
              <Area type="monotone" dataKey="value" stroke="#173764" fill="#dce8f5" strokeWidth={3} />
            </AreaChart>
          </ResponsiveContainer>
        </article>

        <article className="panel chart-panel">
          <div className="panel-head"><div><h3>Pending complaint trends</h3><p>Unresolved pending volume by month</p></div></div>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={data?.pendingTrend || []}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="name" /><YAxis allowDecimals={false} /><Tooltip />
              <Bar dataKey="value" fill="#e89b32" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </article>

        <article className="panel chart-panel">
          <div className="panel-head"><div><h3>Department-wise complaints</h3><p>Volume across municipal departments</p></div></div>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={data?.departmentComplaints || []}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="name" /><YAxis allowDecimals={false} /><Tooltip />
              <Bar dataKey="value" fill="#20a878" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </article>

        <article className="panel chart-panel">
          <div className="panel-head"><div><h3>City &amp; area-wise complaints</h3><p>Top reported areas</p></div></div>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={data?.cityAreaComplaints || []}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="name" /><YAxis allowDecimals={false} /><Tooltip />
              <Bar dataKey="value" fill="#7666d6" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </article>
      </section>

      <section className="panel" style={{ padding: 20, marginBottom: 16 }}>
        <h3 style={{ marginTop: 0 }}>Officer Performance</h3>
        <div className="officer-table">
          <div className="officer-table-head">
            <span>Officer</span><span>Department</span><span>Assigned</span><span>In Progress</span><span>Resolved</span><span>Rate</span>
          </div>
          {(data?.officerPerformance || []).map((o) => (
            <div className="officer-row" key={o.name}>
              <div><b>{o.name}</b></div>
              <div>{o.department}</div>
              <div>{o.assigned}</div>
              <div>{o.inProgress}</div>
              <div>{o.resolved}</div>
              <div><strong>{o.completionRate}%</strong></div>
            </div>
          ))}
        </div>
      </section>

      <section className="panel" style={{ padding: 20 }}>
        <h3 style={{ marginTop: 0 }}>Citizen Feedback Log</h3>
        {feedback.length === 0 ? (
          <p className="note">No citizen feedback submitted yet.</p>
        ) : (
          feedback.map((f) => (
            <div className="history-item" key={f.id}>
              <span className={`account-status ${f.isSatisfied ? 'active' : 'inactive'}`}>
                {f.rating}★ · {f.isSatisfied ? 'Satisfied' : 'Unsatisfied'}
              </span>
              <div>
                <strong>{f.complaint?.complaintNumber} — {f.complaint?.title}</strong>
                <p style={{ margin: '3px 0', fontSize: 12 }}>{f.feedback || 'No written comments'}</p>
                <small>By {f.citizen?.name} · {formatDateTime(f.createdAt)}</small>
              </div>
            </div>
          ))
        )}
      </section>
    </>
  )
}

export function AdminComplaints({ defaultStatus = 'ALL' }) {
  const [searchParams] = useSearchParams()
  const [items, setItems] = useState([])
  const [departments, setDepartments] = useState([])
  const [query, setQuery] = useState(searchParams.get('query') || '')
  const [status, setStatus] = useState(defaultStatus)
  const [category, setCategory] = useState('ALL')
  const [departmentId, setDepartmentId] = useState('ALL')
  const [priority, setPriority] = useState('ALL')
  const [loading, setLoading] = useState(true)

  useEffect(() => { setStatus(defaultStatus) }, [defaultStatus])
  useEffect(() => {
    api.get('/departments').then((res) => setDepartments(res?.data?.departments || [])).catch(() => {})
  }, [])

  useEffect(() => {
    let active = true
    setLoading(true)
    const params = new URLSearchParams({
      ...(status !== 'ALL' ? { status } : {}),
      ...(category !== 'ALL' ? { category } : {}),
      ...(departmentId !== 'ALL' ? { departmentId } : {}),
      ...(priority !== 'ALL' ? { priority } : {}),
      ...(query ? { query } : {}),
    })
    api.get(`/admin/complaints?${params.toString()}`)
      .then((res) => { if (active) setItems(res?.data?.complaints || []) })
      .catch(() => {})
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [status, category, departmentId, priority, query])

  function exportComplaintsCsv() {
    const rows = [
      ['Complaint ID', 'Title', 'Category', 'Department', 'Priority', 'Status', 'Pending Verification', 'Address', 'Created At'],
      ...items.map((c) => [
        c.complaintNumber,
        c.title,
        c.category,
        c.department?.name || 'Unassigned',
        c.priority,
        c.status,
        c.pendingVerification ? 'Yes' : 'No',
        c.address,
        c.createdAt,
      ]),
    ]
    const csv = rows.map((r) => r.map((v) => sanitizeCsvCell(v)).join(',')).join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `civiccare-complaints-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <small>COMPLAINT MANAGEMENT</small>
          <h1>{defaultStatus === 'PENDING' ? 'New & Pending Complaints' : 'All Complaints'}</h1>
          <p>Review evidence, confirm department, assign officers, and verify completion.</p>
        </div>
        <button type="button" className="btn btn-outline" onClick={exportComplaintsCsv} disabled={items.length === 0}>
          Export CSV
        </button>
      </div>

      <section className="panel list-panel">
        <div className="list-toolbar filter-wrap">
          <div className="search-box">
            <Search />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search Complaint ID, title or area" />
          </div>
          <select value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>
            <option value="ALL">All Departments</option>
            {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="ALL">All Categories</option>
            {['Road Maintenance', 'Sanitation', 'Water Supply', 'Electrical', 'Drainage', 'Public Infrastructure'].map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <select value={priority} onChange={(e) => setPriority(e.target.value)}>
            <option value="ALL">All Priorities</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
          </select>
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="ALL">All Statuses</option>
            <option value="PENDING">Pending</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="PENDING_VERIFICATION">Pending Verification</option>
            <option value="RESOLVED">Resolved</option>
            <option value="REJECTED">Rejected</option>
          </select>
        </div>

        <div className="full-list">
          {loading ? (
            <div className="empty-state">Loading complaints…</div>
          ) : items.length === 0 ? (
            <div className="empty-state">No complaints match your filters.</div>
          ) : (
            items.map((item) => (
              <Link className="complaint-row" to={`/admin/complaint/${item.id}`} key={item.id}>
                <div className="complaint-thumb">
                  {item.imageUrl ? <AuthImage src={item.imageUrl} alt="" /> : <MapPin />}
                </div>
                <div className="complaint-info">
                  <strong>{item.title}</strong>
                  <span>{item.complaintNumber} · {item.category} · {item.department?.name || 'Unassigned'}</span>
                  <small><MapPin size={12} />{item.address} {item.assignedOfficer ? `· Officer: ${item.assignedOfficer.name}` : ''}</small>
                </div>
                <div className="list-date"><small>Priority</small><PriorityBadge priority={item.priority} /></div>
                <StatusBadge status={item.status} pendingVerification={Boolean(item.pendingVerification)} />
                <ChevronRight className="row-arrow" />
              </Link>
            ))
          )}
        </div>
      </section>
    </>
  )
}

export function AdminDetail() {
  const { id } = useParams()
  const [complaint, setComplaint] = useState(null)
  const [departments, setDepartments] = useState([])
  const [officers, setOfficers] = useState([])
  const [departmentId, setDepartmentId] = useState('')
  const [officerId, setOfficerId] = useState('')
  const [priority, setPriority] = useState('MEDIUM')
  const [status, setStatus] = useState('PENDING')
  const [remarks, setRemarks] = useState('')
  const [internalRemarks, setInternalRemarks] = useState('')
  const [verificationNotes, setVerificationNotes] = useState('')
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState('')

  async function loadAll() {
    try {
      const [cRes, dRes, oRes] = await Promise.all([
        api.get(`/complaints/${id}`),
        api.get('/departments'),
        api.get('/admin/officers'),
      ])
      const c = cRes?.data?.complaint
      setComplaint(c)
      setDepartments(dRes?.data?.departments || [])
      setOfficers(oRes?.data?.officers || [])
      if (c) {
        setDepartmentId(c.departmentId || '')
        setOfficerId(c.assignedOfficerId || '')
        setPriority(c.priority || 'MEDIUM')
        setStatus(c.status || 'PENDING')
        setRemarks(c.remarks || '')
        setInternalRemarks(c.internalRemarks || '')
        setVerificationNotes(c.verificationNotes || '')
      }
    } catch {
      // ignore
    }
  }

  useEffect(() => { loadAll() }, [id])

  async function handleSave() {
    setSaving(true); setMsg('')
    try {
      await api.post(`/admin/complaints/${complaint.id}/assign`, {
        departmentId: departmentId || undefined,
        officerId: officerId || undefined,
        priority,
        status,
        remarks,
        internalRemarks,
      })
      setMsg('Complaint assignment and status saved.')
      await loadAll()
    } catch (err) {
      setMsg(err.message || 'Update failed.')
    } finally {
      setSaving(false)
    }
  }

  async function handleVerify(approved) {
    setSaving(true); setMsg('')
    try {
      await api.post(`/admin/complaints/${complaint.id}/verify`, {
        approved,
        verificationNotes: verificationNotes || (approved ? 'Verified by admin' : 'Reopened for rework'),
      })
      setMsg(approved ? 'Completion verified.' : 'Complaint reopened for officer rework.')
      await loadAll()
    } catch (err) {
      setMsg(err.message || 'Verification failed.')
    } finally {
      setSaving(false)
    }
  }

  if (!complaint) return <div className="panel empty-state">Loading complaint details…</div>

  const isPendingVerification = Boolean(
    complaint.pendingVerification ||
    (complaint.status === 'IN_PROGRESS' && complaint.resolutionSubmittedAt && !complaint.verifiedAt)
  )
  const isClosed = complaint.status === 'RESOLVED' || complaint.status === 'REJECTED'
  const hasCoords = complaint.lat !== null && complaint.lng !== null && Number.isFinite(Number(complaint.lat)) && Number.isFinite(Number(complaint.lng))
  const filteredOfficers = departmentId
    ? officers.filter((o) => o.isActive && o.departmentId === departmentId)
    : officers.filter((o) => o.isActive)

  return (
    <>
      <div className="page-heading">
        <div>
          <small>COMPLAINT DETAILS · {complaint.complaintNumber}</small>
          <h1>{complaint.title}</h1>
          <p><MapPin size={14} />{complaint.address}</p>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <PriorityBadge priority={complaint.priority} />
          <StatusBadge status={complaint.status} pendingVerification={isPendingVerification} />
        </div>
      </div>

      {msg && <div className="form-success" style={{ marginBottom: 14 }}>{msg}</div>}

      <div className="admin-detail-grid">
        <section className="panel detail-left">
          <div className="track-photo">
            {complaint.imageUrl ? (
              <AuthImage src={complaint.imageUrl} alt={complaint.title} />
            ) : (
              <div className="placeholder-photo"><Camera /><span>No original photograph submitted</span></div>
            )}
          </div>
          <div className="detail-facts">
            <div><small>Citizen</small><strong>{complaint.citizen?.name} ({complaint.citizen?.email})</strong></div>
            <div><small>Submitted</small><strong>{formatDateTime(complaint.createdAt)}</strong></div>
            <div><small>Category</small><strong>{complaint.category}</strong></div>
            <div><small>AI Suggestion</small><strong><Sparkles size={12} /> {complaint.aiSuggestion || complaint.aiCategory || `Category: ${complaint.category}`}</strong></div>
            <div><small>Image Source</small><strong>{complaint.imageSource || 'Not recorded'}</strong></div>
            <div><small>GPS Coordinates</small><strong>{hasCoords ? `${Number(complaint.lat).toFixed(6)}, ${Number(complaint.lng).toFixed(6)}${complaint.accuracy ? ` (±${Math.round(complaint.accuracy)} m)` : ''}` : 'Not available'}</strong></div>
          </div>

          <div className="detail-description">
            <h4>Citizen Description</h4>
            <p>{complaint.description}</p>
          </div>

          <h3>Reported Location</h3>
          {hasCoords ? (
            <MapPicker
              position={{ lat: Number(complaint.lat), lng: Number(complaint.lng) }}
              secondaryPosition={complaint.resolutionLocationLat ? { lat: Number(complaint.resolutionLocationLat), lng: Number(complaint.resolutionLocationLng) } : null}
              status={complaint.status}
            />
          ) : (
            <div className="empty-state">No valid map coordinates recorded.</div>
          )}

          {complaint.resolutionReport && (
            <div className="resolution-box">
              <h3>{isPendingVerification ? 'Resolution Report (Pending Verification)' : 'Resolution Report'}</h3>
              <p>{complaint.resolutionReport}</p>
              <div className="resolution-photos-grid">
                {complaint.resolutionImage && (
                  <div><small>Resolution</small><AuthImage src={complaint.resolutionImage} alt="Resolution" /></div>
                )}
                {complaint.resolutionReportDetail?.beforeImageUrl && (
                  <div><small>Before</small><AuthImage src={complaint.resolutionReportDetail.beforeImageUrl} alt="Before" /></div>
                )}
                {complaint.resolutionReportDetail?.afterImageUrl && (
                  <div><small>After</small><AuthImage src={complaint.resolutionReportDetail.afterImageUrl} alt="After" /></div>
                )}
              </div>
              {complaint.verifiedAt && <p className="note">Verified on {formatDateTime(complaint.verifiedAt)}: {complaint.verificationNotes}</p>}
            </div>
          )}

          {complaint.feedback && (
            <div className="feedback-box">
              <h4>Citizen Feedback</h4>
              <p><strong>{complaint.feedback.rating} / 5 Stars</strong> · {complaint.feedback.isSatisfied ? 'Satisfied' : 'Reported Unsatisfactory'}</p>
              <p>{complaint.feedback.feedback}</p>
            </div>
          )}
        </section>

        <aside className="panel admin-actions">
          <h3>Assign &amp; Manage</h3>
          {isClosed && (
            <div className="empty-state officer-closed-note" style={{ marginBottom: 14 }}>
              This complaint is {complaint.status.toLowerCase()}. Assignment and status fields are locked.
            </div>
          )}
          <fieldset disabled={isClosed || saving} style={{ border: 'none', padding: 0, margin: 0 }}>
            <label>
              Department
              <select value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>
                <option value="">Select department</option>
                {departments.filter((d) => d.isActive).map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            </label>
            <label>
              Assign Officer
              <select value={officerId} onChange={(e) => setOfficerId(e.target.value)}>
                <option value="">Select officer</option>
                {filteredOfficers.map((o) => (
                  <option key={o.userId} value={o.userId}>
                    {o.user?.name} ({o.employeeId}) · {o.department?.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Priority
              <select value={priority} onChange={(e) => setPriority(e.target.value)}>
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
              </select>
            </label>
            <label>
              Status
              <select value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="PENDING">Pending</option>
                <option value="IN_PROGRESS">In Progress</option>
                {complaint.resolutionSubmittedAt && <option value="RESOLVED">Resolved</option>}
                <option value="REJECTED">Rejected</option>
              </select>
            </label>
            <label>
              Public Remarks (visible to citizen)
              <textarea value={remarks} onChange={(e) => setRemarks(e.target.value)} />
            </label>
            <label>
              Internal Admin Remarks
              <textarea value={internalRemarks} onChange={(e) => setInternalRemarks(e.target.value)} placeholder="Internal coordination notes…" />
            </label>
            <button className="btn btn-primary submit-complaint" onClick={handleSave} disabled={isClosed || saving}>
              {saving ? 'Saving…' : 'Save & Update Complaint'}
            </button>
          </fieldset>

          {(isPendingVerification || complaint.status === 'RESOLVED') && (
            <div className="action-subform" style={{ marginTop: 16 }}>
              <h4>{isPendingVerification ? 'Verify Submitted Resolution' : 'Resolution Verification Status'}</h4>
              <label>
                Verification Notes
                <textarea value={verificationNotes} onChange={(e) => setVerificationNotes(e.target.value)} placeholder="Inspection verification notes…" />
              </label>
              <div style={{ display: 'flex', gap: 8 }}>
                {isPendingVerification && (
                  <button type="button" className="btn btn-primary" style={{ flex: 1 }} disabled={saving} onClick={() => handleVerify(true)}>
                    Approve &amp; Resolve
                  </button>
                )}
                <button type="button" className="btn btn-outline" style={{ flex: 1 }} disabled={saving} onClick={() => handleVerify(false)}>
                  Reject &amp; Reopen
                </button>
              </div>
            </div>
          )}
        </aside>
      </div>
    </>
  )
}

export function AdminMap() {
  const [items, setItems] = useState([])
  const [category, setCategory] = useState('ALL')
  const [status, setStatus] = useState('ALL')

  useEffect(() => {
    api.get('/admin/complaints?limit=200').then((res) => setItems(res?.data?.complaints || [])).catch(() => {})
  }, [])

  const visible = items.filter((i) =>
    Number.isFinite(Number(i.lat)) && i.lat !== null && Number.isFinite(Number(i.lng)) && i.lng !== null &&
    (category === 'ALL' || i.category === category) &&
    (status === 'ALL' || i.status === status)
  )

  return (
    <>
      <div className="page-heading"><div><small>MAP OPERATIONS</small><h1>Complaint map</h1><p>Inspect reported issues across the city.</p></div></div>
      <section className="map-page panel">
        <div className="map-toolbar">
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="ALL">All Categories</option>
            {['Road Maintenance', 'Sanitation', 'Water Supply', 'Electrical', 'Drainage'].map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="ALL">All Statuses</option>
            <option value="PENDING">Pending</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="RESOLVED">Resolved</option>
          </select>
        </div>
        <MapContainer center={[12.8710, 74.8420]} zoom={10} className="admin-leaflet">
          <TileLayer attribution="&copy; OpenStreetMap" url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
          {visible.map((item) => (
            <Marker key={item.id} position={[item.lat, item.lng]} icon={markerIcon(item.status)}>
              <Popup>
                <div className="map-popup">
                  <small>{item.complaintNumber}</small>
                  <strong>{item.title}</strong>
                  <span>{item.category}</span>
                  <StatusBadge status={item.status} />
                  <Link to={`/admin/complaint/${item.id}`}>View details <ChevronRight size={14} /></Link>
                </div>
              </Popup>
            </Marker>
          ))}
        </MapContainer>
      </section>
    </>
  )
}

export function DepartmentManagement() {
  const [departments, setDepartments] = useState([])
  const [editing, setEditing] = useState(null)
  const [selectedDept, setSelectedDept] = useState(null)
  const [form, setForm] = useState({ name: '', description: '', head: '', contactEmail: '', contactPhone: '', address: '', isActive: true })
  const [msg, setMsg] = useState('')
  const [loadingDepartments, setLoadingDepartments] = useState(true)
  const [savingDepartment, setSavingDepartment] = useState(false)

  async function loadDepartments() {
    setLoadingDepartments(true)
    try {
      const res = await api.get('/departments')
      setDepartments(res?.data?.departments || [])
      setMsg('')
    } catch (err) {
      setMsg(err.message || 'Unable to load departments. Please try again.')
    } finally {
      setLoadingDepartments(false)
    }
  }

  useEffect(() => { loadDepartments() }, [])

  function openForm(dept = null) {
    setEditing(dept?.id || 'new')
    setForm(dept ? {
      name: dept.name || '',
      description: dept.description || '',
      head: dept.head || '',
      contactEmail: dept.contactEmail || '',
      contactPhone: dept.contactPhone || '',
      address: dept.address || '',
      isActive: dept.isActive !== false,
    } : { name: '', description: '', head: '', contactEmail: '', contactPhone: '', address: '', isActive: true })
  }

  async function save(e) {
    e.preventDefault()
    setMsg('')
    setSavingDepartment(true)
    try {
      if (editing === 'new') await api.post('/departments', form)
      else await api.put(`/departments/${editing}`, form)
      setEditing(null)
      setMsg('Department saved successfully.')
      await loadDepartments()
    } catch (err) {
      setMsg(err.message || 'Unable to save department.')
    } finally {
      setSavingDepartment(false)
    }
  }

  async function toggleStatus(dept) {
    setMsg('')
    try {
      await api.put(`/departments/${dept.id}`, { isActive: !dept.isActive })
      setMsg(`Department ${dept.isActive ? 'deactivated' : 'activated'} successfully.`)
      await loadDepartments()
    } catch (err) {
      setMsg(err.message || 'Unable to change department status.')
    }
  }

  async function viewDetails(id) {
    try {
      const res = await api.get(`/departments/${id}`)
      if (res?.data?.department) setSelectedDept(res.data.department)
      else setMsg('Department details were not returned by the server.')
    } catch (err) {
      setMsg(err.message || 'Unable to load department details.')
    }
  }

  return (
    <>
      <div className="page-heading">
        <div><small>ADMINISTRATION</small><h1>Department Management</h1><p>Create departments, assign heads, manage officers, and monitor performance.</p></div>
        <button className="btn btn-primary" onClick={() => openForm()}><Building2 size={17} />Create Department</button>
      </div>
      {msg && <div className="form-success" role="status" style={{ marginBottom: 12 }}>{msg}</div>}

      {editing && (
        <form className="panel department-form" onSubmit={save}>
          <h3>{editing === 'new' ? 'Create department' : 'Edit department'}</h3>
          <div className="department-form-grid">
            <label>Department Name<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></label>
            <label>Department Head<input value={form.head} onChange={(e) => setForm({ ...form, head: e.target.value })} /></label>
            <label>Contact Email<input type="email" value={form.contactEmail} onChange={(e) => setForm({ ...form, contactEmail: e.target.value })} /></label>
            <label>Contact Phone<input value={form.contactPhone} onChange={(e) => setForm({ ...form, contactPhone: e.target.value })} /></label>
            <label>Office Address<input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></label>
            <label>Status
              <select value={form.isActive ? 'active' : 'inactive'} onChange={(e) => setForm({ ...form, isActive: e.target.value === 'active' })}>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </label>
            <label className="full-field">Description<textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>
          </div>
          <div className="form-actions">
            <button type="button" className="btn btn-outline" onClick={() => setEditing(null)}>Cancel</button>
            <button className="btn btn-primary" type="submit" disabled={savingDepartment}>{savingDepartment ? 'Saving…' : 'Save Department'}</button>
          </div>
        </form>
      )}

      {selectedDept && (
        <section className="panel department-form">
          <div className="panel-head" style={{ padding: 0, marginBottom: 12 }}>
            <div><h3>{selectedDept.name} — Details</h3><p>{selectedDept.description}</p></div>
            <button className="btn btn-outline" onClick={() => setSelectedDept(null)}><X size={15} /> Close</button>
          </div>
          <p><strong>Head:</strong> {selectedDept.head || '—'} · <strong>Email:</strong> {selectedDept.contactEmail || '—'} · <strong>Phone:</strong> {selectedDept.contactPhone || '—'}</p>
          <p><strong>Officers ({selectedDept.officers?.length || 0}):</strong> {(selectedDept.officers || []).map((o) => `${o.user?.name} (${o.employeeId})`).join(', ') || 'None'}</p>
          <p><strong>Recent Complaints ({selectedDept.complaints?.length || 0}):</strong> {(selectedDept.complaints || []).slice(0, 5).map((c) => c.complaintNumber).join(', ') || 'None'}</p>
        </section>
      )}

      <section className="department-grid">
        {loadingDepartments ? <div className="empty-state">Loading departments…</div> : departments.length === 0 ? <div className="empty-state">No departments found. Create your first department.</div> : departments.map((d) => (
          <article className="panel department-card" key={d.id}>
            <div className="department-card-head">
              <div className="metric-icon blue"><Building2 /></div>
              <span className={`account-status ${d.isActive ? 'active' : 'inactive'}`}>{d.isActive ? 'Active' : 'Inactive'}</span>
            </div>
            <h3>{d.name}</h3>
            <p>{d.description || 'Municipal service department'}</p>
            <div className="department-meta">
              <span><small>Department Head</small><strong>{d.head || 'Unassigned'}</strong></span>
              <span><small>Officers</small><strong>{d.officers?.length || 0}</strong></span>
            </div>
            <div className="department-counts">
              <span><b>{d.counts?.total ?? 0}</b><small>Total</small></span>
              <span><b>{d.counts?.pending ?? 0}</b><small>Pending</small></span>
              <span><b>{d.counts?.inProgress ?? 0}</b><small>In Progress</small></span>
              <span><b>{d.counts?.resolved ?? 0}</b><small>Resolved</small></span>
            </div>
            <div className="department-actions">
              <button className="btn btn-outline" onClick={() => viewDetails(d.id)}><Eye size={14} /> Details</button>
              <button className="btn btn-outline" onClick={() => openForm(d)}>Edit</button>
              <button className="btn btn-outline" onClick={() => toggleStatus(d)}>{d.isActive ? 'Deactivate' : 'Activate'}</button>
            </div>
          </article>
        ))}
      </section>
    </>
  )
}

export function OfficerManagement() {
  const [officers, setOfficers] = useState([])
  const [departments, setDepartments] = useState([])
  const [editing, setEditing] = useState(null)
  const [activityModal, setActivityModal] = useState(null)
  const [msg, setMsg] = useState('')
  const [loadingOfficers, setLoadingOfficers] = useState(true)
  const [savingOfficer, setSavingOfficer] = useState(false)
  const [form, setForm] = useState({
    name: '', email: '', password: '', phone: '', departmentId: '', designation: 'Field Officer',
    employeeId: '', area: '', isActive: true,
    permissions: { canAccept: true, canInspect: true, canResolve: true, canReassign: false },
  })

  async function loadAll() {
    setLoadingOfficers(true)
    try {
      const [oRes, dRes] = await Promise.all([api.get('/admin/officers'), api.get('/departments')])
      setOfficers(oRes?.data?.officers || [])
      setDepartments(dRes?.data?.departments || [])
    } catch (err) {
      setMsg(err.message || 'Unable to load officers and departments.')
    } finally {
      setLoadingOfficers(false)
    }
  }

  useEffect(() => { loadAll() }, [])

  function openOfficer(off = null) {
    setEditing(off?.id || 'new')
    setForm(off ? {
      name: off.user?.name || '',
      email: off.user?.email || '',
      password: '',
      phone: off.user?.phone || '',
      departmentId: off.departmentId || departments[0]?.id || '',
      designation: off.designation || 'Field Officer',
      employeeId: off.employeeId || '',
      area: off.area || '',
      isActive: off.isActive !== false,
      permissions: off.permissions || { canAccept: true, canInspect: true, canResolve: true, canReassign: false },
    } : {
      name: '', email: '', password: '', phone: '', departmentId: departments[0]?.id || '',
      designation: 'Field Officer', employeeId: '', area: '', isActive: true,
      permissions: { canAccept: true, canInspect: true, canResolve: true, canReassign: false },
    })
  }

  async function save(e) {
    e.preventDefault()
    setMsg('')
    setSavingOfficer(true)
    try {
      if (editing === 'new') {
        if (!form.password || form.password.length < 8) {
          setMsg('Enter an initial password with at least 8 characters.')
          return
        }
        await api.post('/admin/officers', form)
      } else {
        const payload = { ...form }
        delete payload.password
        await api.put(`/admin/officers/${editing}`, payload)
      }
      setEditing(null)
      setMsg('Officer record saved successfully.')
      await loadAll()
    } catch (err) {
      setMsg(err.message || 'Unable to save officer.')
    } finally {
      setSavingOfficer(false)
    }
  }

  async function viewActivity(officerId) {
    const res = await api.get(`/admin/officers/${officerId}/activity`).catch(() => null)
    if (res?.data) setActivityModal(res.data)
  }

  return (
    <>
      <div className="page-heading">
        <div><small>ADMINISTRATION</small><h1>Officer Management</h1><p>Register officers, assign departments &amp; service areas, monitor workload, and manage permissions.</p></div>
        <button className="btn btn-primary" onClick={() => openOfficer()}><Users size={17} />Register Officer</button>
      </div>
      {msg && <div className="form-success" style={{ marginBottom: 12 }}>{msg}</div>}

      {editing && (
        <form className="panel department-form" onSubmit={save}>
          <h3>{editing === 'new' ? 'Register officer' : 'Edit officer'}</h3>
          <div className="department-form-grid">
            <label>Full Name<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></label>
            <label>Official Email<input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required /></label>
            <label>Department
              <select value={form.departmentId} onChange={(e) => setForm({ ...form, departmentId: e.target.value })} required>
                <option value="">Select department</option>
                {departments.filter((d) => d.isActive).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </label>
            <label>Designation<input value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} /></label>
            <label>Employee ID<input value={form.employeeId} onChange={(e) => setForm({ ...form, employeeId: e.target.value })} placeholder="Auto-generated if blank" /></label>
            <label>Service Area<input value={form.area} onChange={(e) => setForm({ ...form, area: e.target.value })} /></label>
            <label>Phone<input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></label>
            <label>Status
              <select value={form.isActive ? 'active' : 'inactive'} onChange={(e) => setForm({ ...form, isActive: e.target.value === 'active' })}>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </label>
            {editing === 'new' && (
              <label>Initial Password<input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="At least 8 characters" required minLength={8} /></label>
            )}
            <div className="full-field permissions-box">
              <strong>Officer Permissions</strong>
              <div className="permissions-checks">
                {[
                  ['canAccept', 'Accept Assignments'],
                  ['canInspect', 'Add Inspection Updates'],
                  ['canResolve', 'Submit Resolution Reports'],
                  ['canReassign', 'Request Reassignment'],
                ].map(([k, label]) => (
                  <label key={k} className="checkbox-row">
                    <input
                      type="checkbox"
                      checked={Boolean(form.permissions?.[k])}
                      onChange={(e) => setForm({ ...form, permissions: { ...form.permissions, [k]: e.target.checked } })}
                    />
                    {label}
                  </label>
                ))}
              </div>
            </div>
          </div>
          <div className="form-actions">
            <button type="button" className="btn btn-outline" onClick={() => setEditing(null)}>Cancel</button>
            <button className="btn btn-primary" type="submit" disabled={savingOfficer}>{savingOfficer ? 'Saving…' : 'Save Officer'}</button>
          </div>
        </form>
      )}

      {activityModal && (
        <section className="panel department-form">
          <div className="panel-head" style={{ padding: 0, marginBottom: 12 }}>
            <div><h3>{activityModal.officer?.user?.name} — Activity &amp; Workload</h3><p>{activityModal.officer?.department?.name}</p></div>
            <button className="btn btn-outline" onClick={() => setActivityModal(null)}><X size={15} /> Close</button>
          </div>
          {(activityModal.history || []).length === 0 ? (
            <p className="note">No recorded field actions yet.</p>
          ) : (
            activityModal.history.slice(0, 8).map((h) => (
              <div className="history-item" key={h.id}>
                <StatusBadge status={h.status} />
                <div><strong>{h.complaint?.complaintNumber}: {h.remarks}</strong><small>{formatDateTime(h.createdAt)}</small></div>
              </div>
            ))
          )}
        </section>
      )}

      <section className="panel officer-table">
        {loadingOfficers ? <div className="empty-state">Loading officers…</div> : officers.length === 0 ? <div className="empty-state">No officers found. Register an officer to get started.</div> : <>
        <div className="officer-table-head">
          <span>Officer</span><span>Department</span><span>Service Area</span><span>Workload</span><span>Status</span><span>Actions</span>
        </div>
        {officers.map((o) => (
          <div className="officer-row" key={o.id}>
            <div><b>{o.user?.name}</b><small>{o.employeeId} · {o.user?.email}</small></div>
            <div><b>{o.department?.name}</b><small>{o.designation}</small></div>
            <div>{o.area || 'All zones'}</div>
            <div><strong>{o.workload?.resolved || 0}</strong> / {o.workload?.total || 0} resolved</div>
            <div><span className={`account-status ${o.isActive ? 'active' : 'inactive'}`}>{o.isActive ? 'Active' : 'Inactive'}</span></div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button className="btn btn-outline" onClick={() => viewActivity(o.id)}>Activity</button>
              <button className="btn btn-outline" onClick={() => openOfficer(o)}>Edit</button>
            </div>
          </div>
        ))}
        </>}
      </section>
    </>
  )
}

export function UserManagement() {
  const [users, setUsers] = useState([])
  const [roleFilter, setRoleFilter] = useState('ALL')
  const [query, setQuery] = useState('')

  async function loadUsers() {
    const res = await api.get('/admin/users').catch(() => null)
    if (res?.data?.users) setUsers(res.data.users)
  }

  useEffect(() => { loadUsers() }, [])

  async function toggleUser(u) {
    await api.patch(`/admin/users/${u.id}/status`, { isActive: !u.isActive }).catch(() => {})
    await loadUsers()
  }

  const visible = users.filter((u) => {
    const matchRole = roleFilter === 'ALL' || u.role === roleFilter
    const matchQuery = `${u.name} ${u.email}`.toLowerCase().includes(query.toLowerCase())
    return matchRole && matchQuery
  })

  return (
    <>
      <div className="page-heading"><div><small>ADMINISTRATION</small><h1>User Management</h1><p>Manage registered citizens, field officers, and administrators.</p></div></div>
      <section className="panel list-panel">
        <div className="list-toolbar">
          <div className="search-box"><Search /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by name or email" /></div>
          <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
            <option value="ALL">All Roles</option>
            <option value="CITIZEN">Citizens</option>
            <option value="OFFICER">Officers</option>
            <option value="ADMIN">Admins</option>
          </select>
        </div>
        <div className="officer-table">
          <div className="officer-table-head">
            <span>User</span><span>Role</span><span>Joined</span><span>Activity</span><span>Status</span><span>Action</span>
          </div>
          {visible.map((u) => (
            <div className="officer-row" key={u.id}>
              <div><b>{u.name}</b><small>{u.email}</small></div>
              <div><b>{u.role}</b><small>{u.phone || '—'}</small></div>
              <div>{formatDate(u.createdAt)}</div>
              <div>{u._count?.complaints || u._count?.complaintsAssigned || 0} complaints</div>
              <div><span className={`account-status ${u.isActive ? 'active' : 'inactive'}`}>{u.isActive ? 'Active' : 'Inactive'}</span></div>
              <div>
                <button className="btn btn-outline" onClick={() => toggleUser(u)}>
                  {u.isActive ? 'Deactivate' : 'Activate'}
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </>
  )
}
