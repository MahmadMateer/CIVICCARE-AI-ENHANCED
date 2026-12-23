import { useState } from 'react'
import { Link } from 'react-router-dom'
import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet'
import {
  CheckCircle2, Clock3, MapPin, Search, ShieldCheck, Building2, Camera
} from 'lucide-react'
import { api, resolveUploadUrl } from '../api.js'
import { StatusBadge, formatDate, markerIcon } from '../components/SharedUI.jsx'

export function PublicVerificationWidget() {
  const [refInput, setRefInput] = useState('')
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function verifyRef(e) {
    e.preventDefault()
    const trimmed = refInput.trim().toUpperCase()
    if (!trimmed) return
    setLoading(true)
    setError('')
    setResult(null)
    try {
      const res = await api.get(`/public/verify/${encodeURIComponent(trimmed)}`)
      setResult(res?.data?.verification || null)
    } catch (err) {
      setError(err.message || 'Complaint reference not found.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="verify-card">
      <div className="verify-head">
        <div>
          <span className="verify-kicker"><ShieldCheck size={14} /> Complaint Reference Verification</span>
          <h3>Verify any complaint reference number</h3>
          <p>Check live municipal status using a public reference ID (privacy-safe: citizen identity is never shown).</p>
        </div>
      </div>
      <form className="verify-form" onSubmit={verifyRef}>
        <div className="verify-input-wrap">
          <Search size={17} />
          <input
            aria-label="Complaint Reference Number"
            value={refInput}
            onChange={(e) => setRefInput(e.target.value)}
            placeholder="Enter reference ID (e.g. CC-2026-1048)"
          />
        </div>
        <button type="submit" className="btn btn-primary" disabled={loading}>
          {loading ? 'Verifying…' : 'Verify Status'}
        </button>
      </form>
      {error && <div className="form-error" role="alert" style={{ marginTop: 12 }}>{error}</div>}
      {result && (
        <div className="verify-result" role="status">
          <div className="verify-result-top">
            <div>
              <small>{result.complaintNumber} · {result.category}</small>
              <strong>{result.title}</strong>
            </div>
            <StatusBadge status={result.status} />
          </div>
          <div className="verify-result-meta">
            <span><Building2 size={13} /> {result.departmentName}</span>
            <span><MapPin size={13} /> {result.area}</span>
            <span><Clock3 size={13} /> Reported {formatDate(result.createdAt)}</span>
          </div>
          <p className="verify-remark">Latest update: {result.latestUpdate}</p>
        </div>
      )}
    </div>
  )
}

export function PublicIssuesExplorer({
  issues = [],
  recentResolutions = [],
  loading = false,
  compact = false,
  title = 'Public Issues & Recent Resolutions',
  subtitle = 'Explore privacy-safe civic reports and verified municipal resolutions across the city.',
}) {
  const [categoryFilter, setCategoryFilter] = useState('ALL')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [query, setQuery] = useState('')

  const categories = Array.from(new Set(issues.map((i) => i.category).filter(Boolean)))
  const filtered = issues.filter((item) => {
    const matchCat = categoryFilter === 'ALL' || item.category === categoryFilter
    const matchStatus = statusFilter === 'ALL' || item.status === statusFilter
    const matchQuery = !query.trim() || `${item.complaintNumber} ${item.title} ${item.area} ${item.category}`.toLowerCase().includes(query.toLowerCase())
    return matchCat && matchStatus && matchQuery
  })

  const mapped = filtered.filter((i) => Number.isFinite(Number(i.lat)) && Number.isFinite(Number(i.lng)))
  const mapCenter = mapped[0] ? [Number(mapped[0].lat), Number(mapped[0].lng)] : [12.8704, 74.8429]

  return (
    <div className="public-issues-block">
      <div className="section-heading">
        <div>
          <small>TRANSPARENCY &amp; CIVIC IMPACT</small>
          <h2>{title}</h2>
        </div>
        <p>{subtitle}</p>
      </div>

      <PublicVerificationWidget />

      <div className="public-map-shell panel">
        <div className="public-map-toolbar">
          <div className="search-box" style={{ flex: 1, minWidth: 200 }}>
            <Search size={16} />
            <input
              aria-label="Filter public issues"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search area, category or reference ID"
            />
          </div>
          <select aria-label="Filter by category" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
            <option value="ALL">All Categories</option>
            {categories.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <select aria-label="Filter by status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="ALL">All Statuses</option>
            <option value="PENDING">Pending</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="RESOLVED">Resolved</option>
          </select>
        </div>

        <div className="public-map-grid">
          <div className="public-map-canvas">
            {loading ? (
              <div className="empty-state">Loading live civic map…</div>
            ) : (
              <MapContainer center={mapCenter} zoom={11} scrollWheelZoom={false} className="public-leaflet">
                <TileLayer attribution="&copy; OpenStreetMap" url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
                {mapped.map((item) => (
                  <Marker key={item.id} position={[Number(item.lat), Number(item.lng)]} icon={markerIcon(item.status)}>
                    <Popup>
                      <div className="map-popup">
                        <small>{item.complaintNumber} · {item.category}</small>
                        <strong>{item.title}</strong>
                        <span>{item.area}</span>
                        <StatusBadge status={item.status} />
                      </div>
                    </Popup>
                  </Marker>
                ))}
              </MapContainer>
            )}
          </div>

          <div className="public-issue-feed">
            <div className="feed-head">
              <strong>Live Civic Feed ({filtered.length})</strong>
              <span>Privacy-safe area view</span>
            </div>
            {filtered.length === 0 ? (
              <div className="empty-state">No public issues match your current filters.</div>
            ) : (
              <div className="feed-scroll">
                {filtered.slice(0, compact ? 6 : 14).map((item) => (
                  <div className="feed-item" key={item.id}>
                    <div className="feed-item-top">
                      <small>{item.complaintNumber} · {item.category}</small>
                      <StatusBadge status={item.status} />
                    </div>
                    <strong>{item.title}</strong>
                    <div className="feed-item-meta">
                      <span><MapPin size={12} /> {item.area}</span>
                      <span>{item.departmentName}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {recentResolutions.length > 0 && (
        <div className="resolutions-showcase">
          <div className="resolutions-head">
            <h3><CheckCircle2 size={18} /> Recent Municipal Resolutions</h3>
            <Link to="/citizen/report" className="btn btn-outline" style={{ height: 36, fontSize: 12 }}>Report an Issue</Link>
          </div>
          <div className="resolutions-grid">
            {recentResolutions.slice(0, 3).map((resItem) => (
              <article className="resolution-card panel" key={resItem.id}>
                <div className="resolution-card-media">
                  {resItem.beforeImageUrl || resItem.afterImageUrl ? (
                    <div className="before-after-pair">
                      {resItem.beforeImageUrl && (
                        <div>
                          <span>Before</span>
                          <img src={resolveUploadUrl(resItem.beforeImageUrl)} alt="Before resolution" loading="lazy" />
                        </div>
                      )}
                      {resItem.afterImageUrl && (
                        <div>
                          <span>After</span>
                          <img src={resolveUploadUrl(resItem.afterImageUrl)} alt="After resolution" loading="lazy" />
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="resolution-placeholder">
                      <Camera size={22} />
                      <span>Verified Resolution Recorded</span>
                    </div>
                  )}
                </div>
                <div className="resolution-card-body">
                  <div className="feed-item-top">
                    <small>{resItem.category}</small>
                    <StatusBadge status={resItem.status} />
                  </div>
                  <h4>{resItem.title}</h4>
                  <p><MapPin size={13} /> {resItem.area} · {resItem.departmentName}</p>
                  <small className="note">Resolved {formatDate(resItem.resolvedAt || resItem.createdAt)}</small>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
