import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet'
import {
  AlertTriangle, Camera, CheckCircle2, ChevronRight, Clock3, FileText,
  LocateFixed, MapPin, Navigation, Search, ShieldCheck, Sparkles, TrendingUp, Upload
} from 'lucide-react'
import {
  Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis
} from 'recharts'
import { api, resolveUploadUrl } from '../api.js'
import { getUser } from '../authStorage.js'
import {
  AuthImage, MapPicker, PriorityBadge, StatusBadge, formatDate, formatDateTime, markerIcon
} from '../components/SharedUI.jsx'

const COLORS = ['#173764', '#20a878', '#f5a623', '#7666d6', '#557da9']

export function OfficerDashboard() {
  const user = getUser()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [dashboardError, setDashboardError] = useState('')

  useEffect(() => {
    let active = true
    setLoading(true)
    setDashboardError('')
    api.get('/officers/dashboard-stats')
      .then((res) => { if (active) setData(res?.data || null) })
      .catch((err) => { if (active) setDashboardError(err.message || 'Unable to load officer dashboard.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  const stats = data?.stats || { total: 0, newAssignments: 0, pending: 0, inProgress: 0, pendingVerification: 0, resolved: 0, highPriority: 0 }
  const workloadByStatus = data?.workloadByStatus || []
  const workloadByCategory = data?.workloadByCategory || []
  const recent = data?.recentComplaints || []
  const activity = data?.recentActivity || []

  const metrics = [
    ['Assigned Complaints', stats.total, FileText, 'blue'],
    ['New Assignments', stats.newAssignments, AlertTriangle, 'amber'],
    ['Pending', stats.pending, Clock3, 'orange'],
    ['In Progress', stats.inProgress, TrendingUp, 'purple'],
    ['Pending Verification', stats.pendingVerification ?? 0, Clock3, 'amber'],
    ['Verified Resolved', stats.resolved, CheckCircle2, 'green'],
    ['High Priority', stats.highPriority, ShieldCheck, 'amber'],
  ]

  return (
    <>
      <div className="page-heading">
        <div>
          <small>OFFICER WORKSPACE</small>
          <h1>Good day, {user?.name?.split(' ')[0] || 'Officer'}</h1>
          <p>Review assigned complaints, capture field inspections, and submit verified resolutions.</p>
        </div>
      </div>

      {dashboardError && <div className="form-error officer-load-error" role="alert">{dashboardError} Please refresh the page or sign in again.</div>}

      <section className="admin-metrics officer-metrics">
        {metrics.map(([label, value, Icon, color]) => (
          <article className="metric-card" key={label}>
            <div className={`metric-icon ${color}`}><Icon /></div>
            <div><span>{label}</span><strong>{loading ? '—' : value}</strong></div>
          </article>
        ))}
      </section>

      <section className="admin-chart-grid">
        <article className="panel chart-panel">
          <div className="panel-head"><div><h3>Workload by status</h3><p>Current assignment distribution</p></div></div>
          {workloadByStatus.length ? (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={workloadByStatus}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="name" />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="value" fill="#173764" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="chart-empty">No assignments yet.</div>
          )}
        </article>

        <article className="panel chart-panel">
          <div className="panel-head"><div><h3>Assigned categories</h3><p>Breakdown by problem type</p></div></div>
          {workloadByCategory.length ? (
            <div className="pie-wrap">
              <ResponsiveContainer width="55%" height={210}>
                <PieChart>
                  <Pie data={workloadByCategory} dataKey="value" innerRadius={48} outerRadius={74} paddingAngle={3}>
                    {workloadByCategory.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
              <div className="pie-legend">
                {workloadByCategory.map((c, i) => (
                  <div key={c.name}>
                    <i style={{ background: COLORS[i % COLORS.length] }} />
                    <span>{c.name}</span>
                    <strong>{c.value}</strong>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="chart-empty">No category workload data.</div>
          )}
        </article>
      </section>

      <section className="dashboard-grid">
        <article className="panel recent-panel">
          <div className="panel-head">
            <div><h3>Assigned complaints</h3><p>Your latest field assignments</p></div>
            <Link to="/officer/complaints">View all</Link>
          </div>
          <div className="complaint-list">
            {!loading && !dashboardError && recent.length === 0 && <div className="empty-state">No complaints assigned to you yet.</div>}
            {loading && <div className="empty-state">Loading assigned complaints…</div>}
            {recent.map((item) => (
              <Link className="complaint-row" to={`/officer/complaint/${item.id}`} key={item.id}>
                <div className="complaint-thumb">
                  {item.imageUrl ? <img src={resolveUploadUrl(item.imageUrl)} alt="" /> : <MapPin />}
                </div>
                <div className="complaint-info">
                  <strong>{item.title}</strong>
                  <span>{item.complaintNumber} · {item.category}</span>
                  <small><MapPin size={12} />{item.address}</small>
                </div>
                <PriorityBadge priority={item.priority} />
                <StatusBadge status={item.status} />
                <ChevronRight className="row-arrow" />
              </Link>
            ))}
          </div>
        </article>

        <article className="panel activity-panel">
          <div className="panel-head"><div><h3>Recent activity</h3><p>Field updates &amp; assignments</p></div></div>
          {loading ? (
            <div className="empty-state">Loading recent activity…</div>
          ) : activity.length === 0 ? (
            <div className="empty-state">No recent field activity.</div>
          ) : (
            activity.map((h) => (
              <div className="activity-row" key={h.id}>
                <span className="activity-dot purple" />
                <div>
                  <strong>{h.complaint?.complaintNumber} · {h.status}</strong>
                  <p>{h.remarks || h.complaint?.title}</p>
                  <small>{formatDateTime(h.createdAt)}</small>
                </div>
              </div>
            ))
          )}
        </article>
      </section>
    </>
  )
}

export function OfficerComplaints({ filterStatus = 'ALL', mode = 'all' }) {
  const [searchParams] = useSearchParams()
  const [complaints, setComplaints] = useState([])
  const [query, setQuery] = useState(searchParams.get('query') || '')
  const [status, setStatus] = useState(filterStatus)
  const [category, setCategory] = useState('ALL')
  const [priority, setPriority] = useState('ALL')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    setStatus(filterStatus)
  }, [filterStatus])

  useEffect(() => {
    let active = true
    setLoading(true)
    const params = new URLSearchParams({
      ...(status !== 'ALL' ? { status } : {}),
      ...(category !== 'ALL' ? { category } : {}),
      ...(priority !== 'ALL' ? { priority } : {}),
      ...(query ? { query } : {}),
    })
    api.get(`/officers/complaints?${params.toString()}`)
      .then((res) => {
        if (!active) return
        let list = res?.data?.complaints || []
        if (mode === 'new') {
          list = list.filter((c) => !c.acceptedAt && c.status !== 'RESOLVED')
        }
        setComplaints(list)
      })
      .catch(() => {})
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [status, category, priority, query, mode])

  const heading = mode === 'new'
    ? 'New Assignments'
    : filterStatus === 'IN_PROGRESS'
      ? 'In-Progress Work'
      : filterStatus === 'RESOLVED'
        ? 'Completed Complaints'
        : 'Assigned Complaints'

  return (
    <>
      <div className="page-heading">
        <div>
          <small>FIELD OPERATIONS</small>
          <h1>{heading}</h1>
          <p>Filter and manage your authorized civic complaint assignments.</p>
        </div>
      </div>

      <section className="panel list-panel">
        <div className="list-toolbar filter-wrap">
          <div className="search-box">
            <Search />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search complaint ID, title or location" />
          </div>
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="ALL">All Statuses</option>
            <option value="PENDING">Pending</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="RESOLVED">Resolved</option>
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
        </div>

        <div className="full-list">
          {loading ? (
            <div className="empty-state">Loading assigned complaints…</div>
          ) : complaints.length === 0 ? (
            <div className="empty-state">No assigned complaints match your criteria.</div>
          ) : (
            complaints.map((item) => (
              <Link className="complaint-row" to={`/officer/complaint/${item.id}`} key={item.id}>
                <div className="complaint-thumb">
                  {item.imageUrl ? <img src={resolveUploadUrl(item.imageUrl)} alt="" /> : <MapPin />}
                </div>
                <div className="complaint-info">
                  <strong>{item.title}</strong>
                  <span>{item.complaintNumber} · {item.category} · Assigned {formatDate(item.assignment?.assignedAt || item.createdAt)}</span>
                  <small><MapPin size={12} />{item.address}</small>
                </div>
                <div className="list-date"><small>Priority</small><PriorityBadge priority={item.priority} /></div>
                <StatusBadge status={item.status} />
                <ChevronRight className="row-arrow" />
              </Link>
            ))
          )}
        </div>
      </section>
    </>
  )
}

export function OfficerDetail() {
  const { id } = useParams()
  const [complaint, setComplaint] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  const [inspectionRemarks, setInspectionRemarks] = useState('')
  const [inspectionFiles, setInspectionFiles] = useState([])
  const [inspectionType, setInspectionType] = useState('INSPECTION')

  const [resolutionDesc, setResolutionDesc] = useState('')
  const [beforeFile, setBeforeFile] = useState(null)
  const [afterFile, setAfterFile] = useState(null)
  const [resolutionFile, setResolutionFile] = useState(null)
  const [resLoc, setResLoc] = useState({ lat: '', lng: '', accuracy: '' })
  const [capturingGps, setCapturingGps] = useState(false)

  async function loadDetail() {
    setLoading(true)
    setError('')
    try {
      const res = await api.get(`/complaints/${id}`)
      const c = res?.data?.complaint
      setComplaint(c)
      setInspectionRemarks(c?.inspectionRemarks || c?.officerRemarks || '')
      setResolutionDesc(c?.resolutionReport || '')
    } catch (err) {
      setError(err.message || 'Unable to load complaint.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { loadDetail() }, [id])

  async function handleAccept() {
    setBusy(true); setMessage(''); setError('')
    try {
      await api.post(`/officers/complaints/${complaint.id}/accept`, {})
      setMessage('Assignment accepted.')
      await loadDetail()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function handleStartWork() {
    setBusy(true); setMessage(''); setError('')
    try {
      await api.post(`/officers/complaints/${complaint.id}/start`, { remarks: inspectionRemarks || undefined })
      setMessage('Work marked In Progress.')
      await loadDetail()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function handleInspectionSave(e) {
    e.preventDefault()
    setBusy(true); setMessage(''); setError('')
    try {
      const fd = new FormData()
      fd.append('inspectionRemarks', inspectionRemarks)
      fd.append('officerRemarks', inspectionRemarks)
      fd.append('imageType', inspectionType)
      for (const f of inspectionFiles) fd.append('images', f)
      await api.postForm(`/officers/complaints/${complaint.id}/inspection`, fd)
      setInspectionFiles([])
      setMessage('Inspection remarks & photos saved. Citizen evidence remains locked.')
      await loadDetail()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  function captureResolutionGps() {
    if (!navigator.geolocation) {
      setError('Geolocation is unavailable in this browser.')
      return
    }
    setCapturingGps(true)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setResLoc({
          lat: pos.coords.latitude.toFixed(6),
          lng: pos.coords.longitude.toFixed(6),
          accuracy: String(Math.round(pos.coords.accuracy)),
        })
        setCapturingGps(false)
      },
      () => {
        setError('Unable to capture resolution GPS location.')
        setCapturingGps(false)
      },
      { enableHighAccuracy: true, timeout: 12000 }
    )
  }

  async function handleSubmitResolution(e) {
    e.preventDefault()
    if (!resolutionDesc.trim() || resolutionDesc.trim().length < 5) {
      setError('Please enter detailed resolution completion remarks.')
      return
    }
    setBusy(true); setMessage(''); setError('')
    try {
      const fd = new FormData()
      fd.append('description', resolutionDesc.trim())
      if (resLoc.lat) fd.append('locationLat', resLoc.lat)
      if (resLoc.lng) fd.append('locationLng', resLoc.lng)
      if (resLoc.accuracy) fd.append('locationAccuracy', resLoc.accuracy)
      if (beforeFile) fd.append('beforeImage', beforeFile)
      if (afterFile) fd.append('afterImage', afterFile)
      if (resolutionFile) fd.append('resolutionImage', resolutionFile)
      await api.postForm(`/officers/complaints/${complaint.id}/resolution`, fd)
      setMessage('Resolution report submitted for administrator verification.')
      await loadDetail()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  if (loading) return <div className="panel empty-state">Loading complaint…</div>
  if (error && !complaint) return <div className="panel empty-admin"><ShieldCheck /><h3>Access Restricted or Not Found</h3><p>{error}</p></div>

  const isPendingVerification = Boolean(
    complaint?.pendingVerification ||
    (complaint?.status === 'IN_PROGRESS' && complaint?.resolutionSubmittedAt && !complaint?.verifiedAt)
  )
  const isClosed = complaint.status === 'RESOLVED' || complaint.status === 'REJECTED'

  return (
    <>
      <div className="page-heading">
        <div>
          <small>ASSIGNED COMPLAINT · {complaint.complaintNumber}</small>
          <h1>{complaint.title}</h1>
          <p><MapPin size={14} />{complaint.address}</p>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <PriorityBadge priority={complaint.priority} />
          <StatusBadge status={complaint.status} pendingVerification={isPendingVerification} />
        </div>
      </div>

      {error && <div className="form-error" style={{ marginBottom: 14 }}>{error}</div>}
      {message && <div className="form-success" style={{ marginBottom: 14 }}>{message}</div>}

      <div className="admin-detail-grid">
        <section className="panel detail-left">
          <div className="track-photo">
            {complaint.imageUrl ? (
              <AuthImage src={complaint.imageUrl} alt={complaint.title} />
            ) : (
              <div className="placeholder-photo"><Camera /><span>No original photograph submitted</span></div>
            )}
          </div>
          <p className="note" style={{ marginTop: 8 }}>
            <ShieldCheck size={13} /> Original citizen evidence and GPS coordinates are locked and cannot be deleted or overwritten.
          </p>

          <div className="detail-facts">
            <div><small>Citizen</small><strong>{complaint.citizen?.name || 'Citizen'}</strong></div>
            <div><small>Category</small><strong>{complaint.category}</strong></div>
            <div><small>Department</small><strong>{complaint.department?.name || '—'}</strong></div>
            <div><small>Assignment Date</small><strong>{formatDateTime(complaint.assignment?.assignedAt || complaint.createdAt)}</strong></div>
            <div><small>Reported GPS</small><strong>{Number.isFinite(Number(complaint.lat)) && complaint.lat !== null && complaint.lat !== '' && Number.isFinite(Number(complaint.lng)) && complaint.lng !== null && complaint.lng !== '' ? `${Number(complaint.lat).toFixed(6)}, ${Number(complaint.lng).toFixed(6)}` : 'Location not available'}</strong></div>
            <div><small>GPS Accuracy</small><strong>{complaint.accuracy ? `±${Math.round(complaint.accuracy)} m (${complaint.locationMethod || 'GPS'})` : (complaint.locationMethod || 'Manual')}</strong></div>
            {complaint.aiCategory && (
              <div><small>AI Suggestion</small><strong><Sparkles size={12} /> {complaint.aiCategory} ({complaint.aiSuggestion || 'Auto-routed'})</strong></div>
            )}
            <div><small>Priority</small><strong>{complaint.priority}</strong></div>
          </div>

          <div className="detail-description">
            <h4>Citizen Description</h4>
            <p>{complaint.description}</p>
          </div>

          <h3>Original Reported Location</h3>
          {Number.isFinite(Number(complaint.lat)) && complaint.lat !== null && complaint.lat !== '' && Number.isFinite(Number(complaint.lng)) && complaint.lng !== null && complaint.lng !== '' ? (
            <MapPicker
              position={{ lat: Number(complaint.lat), lng: Number(complaint.lng) }}
              secondaryPosition={Number.isFinite(Number(complaint.resolutionLocationLat)) && complaint.resolutionLocationLat !== null && Number.isFinite(Number(complaint.resolutionLocationLng)) && complaint.resolutionLocationLng !== null ? { lat: Number(complaint.resolutionLocationLat), lng: Number(complaint.resolutionLocationLng) } : null}
              status={complaint.status}
            />
          ) : <div className="empty-state">The citizen did not provide valid map coordinates for this complaint.</div>}
          {Number.isFinite(Number(complaint.lat)) && complaint.lat !== null && complaint.lat !== '' && Number.isFinite(Number(complaint.lng)) && complaint.lng !== null && complaint.lng !== '' && <a
            className="btn btn-outline navigate-location"
            target="_blank"
            rel="noreferrer"
            href={`https://www.google.com/maps/search/?api=1&query=${complaint.lat},${complaint.lng}`}
          >
            <Navigation size={17} />Navigate to Location
          </a>}

          {complaint.images?.length > 0 && (
            <div className="field-gallery">
              <h4>Uploaded Evidence &amp; Field Photos ({complaint.images.length})</h4>
              <div className="gallery-grid">
                {complaint.images.map((img) => (
                  <div className="gallery-card" key={img.id}>
                    <AuthImage src={img.url} alt={img.type} />
                    <span>{img.type}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        <aside className="panel admin-actions">
          <h3>Field Operations</h3>
          {isPendingVerification && (
            <div className="verification-pending-banner" role="status" style={{ marginBottom: 14 }}>
              <Clock3 size={18} />
              <div>
                <strong>Pending Admin Verification</strong>
                <span>Resolution report submitted on {formatDateTime(complaint.resolutionSubmittedAt)}. An administrator must approve it before final closure.</span>
              </div>
            </div>
          )}

          {!isClosed && (
            <div className="quick-action-row">
              {!complaint.acceptedAt && (
                <button type="button" className="btn btn-outline" disabled={busy} onClick={handleAccept}>
                  Accept Assignment
                </button>
              )}
              {!complaint.startedAt && !isPendingVerification && (
                <button type="button" className="btn btn-navy" disabled={busy} onClick={handleStartWork}>
                  Start Work
                </button>
              )}
            </div>
          )}

          {!isClosed && !isPendingVerification && <>
          <form onSubmit={handleInspectionSave} className="action-subform">
            <h4>Inspection Remarks &amp; Photos</h4>
            <label>
              Inspection Remarks
              <textarea value={inspectionRemarks} onChange={(e) => setInspectionRemarks(e.target.value)} placeholder="Record site inspection findings…" />
            </label>
            <label>
              Photo Type
              <select value={inspectionType} onChange={(e) => setInspectionType(e.target.value)}>
                <option value="INSPECTION">Inspection Photo</option>
                <option value="BEFORE">Before-Work Photo</option>
                <option value="AFTER">After-Work Photo</option>
              </select>
            </label>
            <label className="resolution-upload">
              <Upload size={16} />{inspectionFiles.length ? `${inspectionFiles.length} file(s) selected` : 'Upload inspection photos'}
              <input type="file" multiple accept="image/jpeg,image/png,image/webp" onChange={(e) => setInspectionFiles(Array.from(e.target.files || []))} />
            </label>
            <button type="submit" className="btn btn-outline" style={{ width: '100%', marginTop: 10 }} disabled={busy}>
              Save Inspection Update
            </button>
          </form>

          <form onSubmit={handleSubmitResolution} className="action-subform">
            <h4>Submit Resolution for Verification</h4>
            <p className="note" style={{ marginTop: 0 }}>Administrators review this report and evidence before marking the complaint officially Resolved.</p>
            <label>
              Before-Work Photo
              <label className="resolution-upload">
                <Upload size={15} />{beforeFile ? beforeFile.name : 'Select before photo'}
                <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setBeforeFile(e.target.files?.[0] || null)} />
              </label>
            </label>
            <label>
              After-Work Photo
              <label className="resolution-upload">
                <Upload size={15} />{afterFile ? afterFile.name : 'Select after photo'}
                <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setAfterFile(e.target.files?.[0] || null)} />
              </label>
            </label>
            <label>
              Resolution Photo
              <label className="resolution-upload">
                <Upload size={15} />{resolutionFile ? resolutionFile.name : 'Select resolution photo'}
                <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setResolutionFile(e.target.files?.[0] || null)} />
              </label>
            </label>
            <button type="button" className="btn btn-outline" style={{ width: '100%', marginTop: 8 }} onClick={captureResolutionGps}>
              <LocateFixed size={15} />{capturingGps ? 'Capturing GPS…' : 'Capture Resolution GPS Separately'}
            </button>
            {resLoc.lat && (
              <p className="note">Resolution GPS: {resLoc.lat}, {resLoc.lng} (±{resLoc.accuracy} m)</p>
            )}
            <label>
              Resolution Details
              <textarea value={resolutionDesc} onChange={(e) => setResolutionDesc(e.target.value)} placeholder="Describe completed repair/action…" required />
            </label>
            <button className="btn btn-primary submit-complaint" type="submit" disabled={busy}>
              {busy ? 'Submitting…' : 'Submit Resolution for Verification'}
            </button>
          </form>
          </>}
          {isClosed && <div className="empty-state officer-closed-note">This complaint is {complaint.status.toLowerCase()}. Field updates and completion submissions are closed.</div>}
        </aside>
      </div>
    </>
  )
}

export function OfficerMap() {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    api.get('/officers/complaints')
      .then((res) => { if (active) setItems(res?.data?.complaints || []) })
      .catch((err) => { if (active) setError(err.message || 'Unable to load assigned complaint locations.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])
  const mappedItems = items.filter((item) => Number.isFinite(Number(item.lat)) && item.lat !== null && item.lat !== '' && Number.isFinite(Number(item.lng)) && item.lng !== null && item.lng !== '')
  return (
    <>
      <div className="page-heading">
        <div>
          <small>LOCATION OPERATIONS</small>
          <h1>Assigned complaint map</h1>
          <p>Navigate to original reported coordinates for assigned complaints.</p>
        </div>
      </div>
      {error && <div className="form-error" role="alert">{error}</div>}
      {loading ? <section className="map-page panel empty-state">Loading assigned locations…</section> : mappedItems.length === 0 ? (
        <section className="map-page panel empty-state">No assigned complaints have valid GPS coordinates yet.</section>
      ) : <section className="map-page panel">
        <MapContainer center={[Number(mappedItems[0].lat), Number(mappedItems[0].lng)]} zoom={11} className="admin-leaflet">
          <TileLayer attribution="&copy; OpenStreetMap" url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
          {mappedItems.map((item) => (
            <Marker key={item.id} position={[Number(item.lat), Number(item.lng)]} icon={markerIcon(item.status)}>
              <Popup>
                <div className="map-popup">
                  <small>{item.complaintNumber}</small>
                  <strong>{item.title}</strong>
                  <StatusBadge status={item.status} />
                  <Link to={`/officer/complaint/${item.id}`}>View details <ChevronRight size={14} /></Link>
                </div>
              </Popup>
            </Marker>
          ))}
        </MapContainer>
      </section>}
    </>
  )
}
