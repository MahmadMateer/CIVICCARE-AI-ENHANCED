import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Activity, ArrowRight, Building2, Camera, CheckCircle2, ChevronDown,
  Construction, Droplets, Eye, FileCheck2, Flame, Globe,
  HelpCircle, Lightbulb, Mail, MapPin, Menu, MessageSquare, Navigation,
  Phone, ShieldCheck, Sparkles, Trash2, Users, Waves, X
} from 'lucide-react'
import { api } from '../api.js'
import { Brand } from '../components/SharedUI.jsx'
import { PublicIssuesExplorer } from './PublicIssuesSection.jsx'

const CIVIC_SERVICES = [
  {
    title: 'Road Damage',
    category: 'Road Maintenance',
    desc: 'Report potholes, cracked pavements, sinkholes, and damaged road edges for rapid repair.',
    icon: Construction,
  },
  {
    title: 'Waste Management',
    category: 'Sanitation',
    desc: 'Flag uncollected garbage piles, overflowing public bins, and sanitation blackspots.',
    icon: Trash2,
  },
  {
    title: 'Water Supply',
    category: 'Water Supply',
    desc: 'Report leaking municipal pipelines, burst mains, and disrupted neighbourhood supply.',
    icon: Droplets,
  },
  {
    title: 'Streetlight Problems',
    category: 'Electrical',
    desc: 'Notify electrical teams about non-functional streetlamps and dark public walkways.',
    icon: Lightbulb,
  },
  {
    title: 'Drainage Issues',
    category: 'Drainage',
    desc: 'Report clogged stormwater drains, sewage overflows, and monsoon waterlogging.',
    icon: Waves,
  },
  {
    title: 'Public Safety',
    category: 'Public Health',
    desc: 'Highlight open manholes, exposed wiring, stagnant water, and urgent civic hazards.',
    icon: Flame,
  },
  {
    title: 'Traffic and Parking',
    category: 'Traffic and Road Safety',
    desc: 'Report faded zebra crossings, broken signals, missing signage, and safety risks.',
    icon: Navigation,
  },
  {
    title: 'Public Infrastructure',
    category: 'Public Infrastructure',
    desc: 'Log damage to bus shelters, parks, public walkways, and community facilities.',
    icon: Building2,
  },
]

const WHY_PILLARS = [
  ['Transparent Complaint Tracking', 'Every report receives a unique reference number and real-time status timeline visible to citizens.', Eye],
  ['Faster Communication', 'Direct routing connects citizen submissions with the exact municipal department and assigned field officer.', MessageSquare],
  ['Location-Based Reporting', 'Browser GPS coordinates, accuracy telemetry, and interactive map pins guide crews straight to the site.', MapPin],
  ['Verified Accountability', 'Original citizen evidence is locked while officers submit inspection notes and before/after resolution proof.', FileCheck2],
  ['Citizen Participation', 'Post-resolution ratings and feedback empower residents to confirm real civic outcomes.', Users],
  ['Digital Governance', 'Live department analytics, SLA tracking, and audit logs help city administrators improve service delivery.', Activity],
]

const FAQS = [
  ['How do I report a civic problem on CIVICCARE?', 'Click "Report a Problem", sign in or create a free citizen account, upload or capture a photograph, allow GPS location (or drop a map pin), and submit your complaint.'],
  ['Can I track a complaint without logging in?', 'Yes. Use the Complaint Reference Verification search on this page with your reference ID (e.g. CC-2026-1048) to view privacy-safe status updates.'],
  ['How is citizen privacy protected on public pages?', 'Public issues and verification views never display citizen names, emails, phone numbers, or exact house addresses—only general area names and rounded coordinates.'],
  ['What happens after an officer finishes working on my complaint?', 'Officers submit a resolution report with evidence for administrator review. Only after an administrator approves and verifies the work does your complaint become officially Resolved, unlocking your 1–5 star rating and feedback form.'],
]

export function LandingNav({ platformConfig }) {
  const [open, setOpen] = useState(false)
  return (
    <header className="public-nav">
      <div className="container nav-inner">
        <Brand platformConfig={platformConfig} />
        <button className="menu-button" onClick={() => setOpen(!open)} aria-label="Toggle menu" aria-expanded={open}>
          {open ? <X size={20} /> : <Menu size={20} />}
        </button>
        <nav className={open ? 'open' : ''} aria-label="Primary navigation">
          <a href="/#home" onClick={() => setOpen(false)}>Home</a>
          <a href="/#about" onClick={() => setOpen(false)}>About</a>
          <a href="/#services" onClick={() => setOpen(false)}>Services</a>
          <a href="/#how-it-works" onClick={() => setOpen(false)}>How It Works</a>
          <a href="/#departments" onClick={() => setOpen(false)}>Departments</a>
          <a href="/#public-issues" onClick={() => setOpen(false)}>Public Issues</a>
          <a href="/#contact" onClick={() => setOpen(false)}>Contact</a>
        </nav>
        <div className="nav-actions">
          <Link className="btn btn-ghost" to="/citizen/login">Login</Link>
          <Link className="btn btn-outline" to="/officer/login">Officer</Link>
          <Link className="btn btn-outline" to="/admin/login">Admin</Link>
          <Link className="btn btn-primary" to="/citizen/login?mode=register">Register</Link>
        </div>
      </div>
    </header>
  )
}

export function LandingPage({ platformConfig }) {
  const navigate = useNavigate()
  const [overview, setOverview] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [openFaq, setOpenFaq] = useState(0)
  const [legalModal, setLegalModal] = useState(null)

  useEffect(() => {
    let active = true
    api.get('/public/overview')
      .then((res) => { if (active) { setOverview(res?.data || null); setLoadError('') } })
      .catch((err) => { if (active) setLoadError(err?.message || 'Live municipal database is currently unavailable.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  const stats = overview?.stats || {
    totalComplaints: 0,
    resolvedComplaints: 0,
    inProgressComplaints: 0,
    pendingComplaints: 0,
    activeDepartments: 0,
    registeredCitizens: 0,
    resolutionRate: 0,
  }
  const hasStats = Boolean(overview && !loadError)
  const displayStat = (val, suffix = '') => (loading || !hasStats ? '—' : `${val}${suffix}`)
  const departments = overview?.departments || []
  const publicIssues = overview?.publicIssues || []
  const recentResolutions = overview?.recentResolutions || []
  const cfg = overview?.config || platformConfig || {}

  return (
    <div className="landing-page-root">
      <a className="skip-link" href="#main-content">Skip to main content</a>
      <LandingNav platformConfig={cfg} />

      <main id="main-content">
        {/* HERO SECTION */}
        <section className="hero-section hero-v2" id="home">
          <div className="hero-glow one" />
          <div className="hero-glow two" />
          <div className="container hero-grid">
            <div className="hero-copy">
              <div className="eyebrow">
                <ShieldCheck size={15} /> Civic Governance &amp; Grievance Resolution
              </div>
              <h1>
                Your City. Your Voice.<br />
                <span>Your Civic Action.</span>
              </h1>
              <p>
                Report public problems, connect with local authorities, and track real solutions.
                Together, we can build cleaner, safer, and better communities.
              </p>
              <div className="hero-actions">
                <button className="btn btn-primary btn-lg" onClick={() => navigate('/citizen/report')}>
                  <Camera size={18} /> Report a Problem
                </button>
                <a className="btn btn-outline btn-lg" href="#how-it-works">
                  Explore How It Works <ArrowRight size={17} />
                </a>
              </div>
              <div className="hero-live-pills">
                <span><CheckCircle2 size={14} /> {displayStat(stats.resolvedComplaints)} Verified Resolved</span>
                <span><Building2 size={14} /> {displayStat(stats.activeDepartments)} Active Departments</span>
                <span><Users size={14} /> {displayStat(stats.registeredCitizens)} Registered Citizens</span>
              </div>
            </div>

            <div className="hero-visual">
              <div className="city-card hero-command-card">
                <div className="city-card-head">
                  <div>
                    <small>PLATFORM OVERVIEW</small>
                    <strong>{cfg.default_city ? `${cfg.default_city} Civic Portal` : 'CIVICCARE Operations'}</strong>
                  </div>
                  <span><i /> {loading ? 'Connecting…' : hasStats ? 'Connected' : 'DB Offline'}</span>
                </div>
                <div className="city-map">
                  <div className="road r1" /><div className="road r2" /><div className="road r3" />
                  <div className="map-block b1" /><div className="map-block b2" /><div className="map-block b3" /><div className="map-block b4" />
                  <div className="pin pin1" title="Pending issue"><MapPin fill="currentColor" /></div>
                  <div className="pin pin2" title="In progress"><MapPin fill="currentColor" /></div>
                  <div className="pin pin3 resolved" title="Verified resolved"><CheckCircle2 /></div>
                  <div className="hero-floating-badge">
                    <Sparkles size={13} /> GPS &amp; Photo Verified
                  </div>
                </div>
                <div className="city-stats">
                  <div><strong>{displayStat(stats.totalComplaints)}</strong><small>Reported</small></div>
                  <div><strong>{displayStat(stats.resolutionRate, '%')}</strong><small>Resolution Rate</small></div>
                  <div><strong>{displayStat(stats.inProgressComplaints)}</strong><small>In Progress</small></div>
                </div>
                {loadError && !loading && (
                  <p className="db-offline-note" role="status">
                    {loadError} Live metrics appear once PostgreSQL is connected.
                  </p>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* LIVE IMPACT SECTION */}
        <section className="stats-strip impact-strip" aria-label="Platform impact">
          <div className="container impact-grid">
            <div><strong>{displayStat(stats.totalComplaints)}</strong><span>Problems Reported</span></div>
            <div><strong>{displayStat(stats.resolvedComplaints)}</strong><span>Verified Resolved</span></div>
            <div><strong>{displayStat(stats.activeDepartments)}</strong><span>Active Departments</span></div>
            <div><strong>{displayStat(stats.registeredCitizens)}</strong><span>Registered Citizens</span></div>
            <div><strong>{displayStat(stats.resolutionRate, '%')}</strong><span>Resolution Rate</span></div>
          </div>
        </section>

        {/* HOW CIVICCARE WORKS */}
        <section className="section" id="how-it-works">
          <div className="container">
            <div className="section-heading">
              <div>
                <small>WORKFLOW</small>
                <h2>How CIVICCARE works</h2>
              </div>
              <p>A transparent four-step civic workflow connecting citizens, municipal administrators, and field officers.</p>
            </div>
            <div className="process-grid">
              {[
                [Camera, '1', 'Report a Problem', 'Upload or capture a photograph, allow GPS location or drop a map pin, and submit in under two minutes.'],
                [ShieldCheck, '2', 'Authorities Review & Assign', 'Municipal administrators verify the category and assign the complaint to the responsible department and officer.'],
                [Construction, '3', 'Officers Take Action', 'Assigned field officers accept the task, add inspection notes, complete repairs, and upload resolution proof.'],
                [CheckCircle2, '4', 'Citizens Track Resolution', 'Citizens follow every status update on a live timeline and submit post-resolution feedback and ratings.'],
              ].map(([Icon, num, title, text]) => (
                <article className="process-card" key={num}>
                  <span className="step-num">0{num}</span>
                  <div className="process-icon"><Icon size={22} /></div>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* CIVIC SERVICES */}
        <section className="section services-section" id="services">
          <div className="container">
            <div className="section-heading">
              <div>
                <small>CIVIC SERVICES</small>
                <h2>Issues you can report</h2>
              </div>
              <p>Select any civic service category below to start a pre-categorized complaint report.</p>
            </div>
            <div className="services-grid">
              {CIVIC_SERVICES.map((svc) => {
                const Icon = svc.icon
                return (
                  <article className="service-card" key={svc.title}>
                    <div className="service-icon"><Icon size={21} /></div>
                    <h3>{svc.title}</h3>
                    <p>{svc.desc}</p>
                    <Link className="service-link" to={`/citizen/report?category=${encodeURIComponent(svc.category)}`}>
                      Report {svc.title} <ArrowRight size={14} />
                    </Link>
                  </article>
                )
              })}
            </div>
          </div>
        </section>

        {/* DEPARTMENT SHOWCASE */}
        <section className="section" id="departments">
          <div className="container">
            <div className="section-heading">
              <div>
                <small>MUNICIPAL DIRECTORY</small>
                <h2>Active civic departments</h2>
              </div>
              <p>Loaded live from the CIVICCARE municipal registry so citizens always see verified department contacts.</p>
            </div>
            {loading ? (
              <div className="empty-state panel">Loading departments…</div>
            ) : departments.length === 0 ? (
              <div className="empty-state panel">No active municipal departments are configured yet.</div>
            ) : (
              <div className="dept-showcase-grid">
                {departments.map((dept) => (
                  <article className="dept-showcase-card panel" key={dept.id}>
                    <div className="dept-showcase-head">
                      <span className="service-icon"><Building2 size={18} /></span>
                      <span className="account-status active">Active</span>
                    </div>
                    <h3>{dept.name}</h3>
                    <p>{dept.description || 'Municipal public grievance resolution unit.'}</p>
                    <div className="dept-showcase-meta">
                      {dept.head && <span><strong>Head:</strong> {dept.head}</span>}
                      {dept.contactEmail && <span><Mail size={12} /> {dept.contactEmail}</span>}
                      {dept.contactPhone && <span><Phone size={12} /> {dept.contactPhone}</span>}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* PUBLIC ISSUES & RECENT RESOLUTIONS */}
        <section className="section public-issues-section" id="public-issues">
          <div className="container">
            <PublicIssuesExplorer
              issues={publicIssues}
              recentResolutions={recentResolutions}
              loading={loading}
              compact
            />
          </div>
        </section>

        {/* WHY CIVICCARE */}
        <section className="section about-section" id="about">
          <div className="container">
            <div className="about-header">
              <small>WHY CIVICCARE</small>
              <h2>Accountability by design.<br />Built for modern cities.</h2>
              <p>Every workflow in CIVICCARE is engineered to protect citizen evidence, enforce role-based responsibility, and accelerate public problem resolution.</p>
            </div>
            <div className="why-grid">
              {WHY_PILLARS.map(([title, desc, Icon]) => (
                <article className="why-card" key={title}>
                  <div className="why-icon"><Icon size={20} /></div>
                  <h3>{title}</h3>
                  <p>{desc}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* FAQ SECTION */}
        <section className="section" id="faq">
          <div className="container">
            <div className="section-heading">
              <div>
                <small>HELP &amp; FAQ</small>
                <h2>Frequently asked questions</h2>
              </div>
              <p>Answers on reporting, tracking, privacy protection, and municipal verification.</p>
            </div>
            <div className="panel faq-landing-panel">
              {FAQS.map(([q, a], idx) => (
                <div className="faq-item" key={q}>
                  <button
                    type="button"
                    className="faq-q faq-q-flex"
                    aria-expanded={openFaq === idx}
                    onClick={() => setOpenFaq(openFaq === idx ? -1 : idx)}
                  >
                    <span><HelpCircle size={16} /> {q}</span>
                    <ChevronDown size={16} className={openFaq === idx ? 'rotated' : ''} />
                  </button>
                  {openFaq === idx && <p className="faq-a">{a}</p>}
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* FINAL CTA */}
        <section className="section cta-banner-section">
          <div className="container">
            <div className="cta-banner">
              <div>
                <small>CIVIC PARTICIPATION</small>
                <h2>Your Voice Can Make a Difference.</h2>
                <p>Report neighbourhood infrastructure issues in seconds and follow every action taken until resolution.</p>
              </div>
              <div className="cta-banner-actions">
                <button className="btn btn-primary btn-lg" onClick={() => navigate('/citizen/report')}>
                  <Camera size={18} /> Report a Problem
                </button>
                <Link className="btn btn-outline btn-lg" to="/citizen/login?mode=register">
                  Join CIVICCARE
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* FOOTER */}
      <footer id="contact">
        <div className="container footer-grid footer-v2">
          <div>
            <Brand light platformConfig={cfg} />
            <p>CIVICCARE connects citizens, field officers, and municipal administrators for transparent civic issue resolution.</p>
          </div>
          <div>
            <h4>Navigation</h4>
            <a href="#about">About</a>
            <a href="#services">Services</a>
            <a href="#departments">Departments</a>
            <Link to="/public-issues">Public Issues Map</Link>
          </div>
          <div>
            <h4>Portals</h4>
            <Link to="/citizen/login">Citizen Login</Link>
            <Link to="/citizen/login?mode=register">Citizen Register</Link>
            <Link to="/officer/login">Officer Login</Link>
            <Link to="/admin/login">Administrator Login</Link>
          </div>
          <div>
            <h4>Contact</h4>
            {cfg.contact_email && <p><Mail size={14} /> {cfg.contact_email}</p>}
            {cfg.contact_phone && <p><Phone size={14} /> {cfg.contact_phone}</p>}
            {cfg.platform_address && <p><Globe size={14} /> {cfg.platform_address}</p>}
          </div>
        </div>
        <div className="container footer-bottom">
          <span>© 2026 {cfg.platform_name || 'CIVICCARE'}. All rights reserved.</span>
          <div className="footer-legal-links">
            <button type="button" onClick={() => setLegalModal('privacy')}>Privacy Policy</button>
            <button type="button" onClick={() => setLegalModal('terms')}>Terms &amp; Conditions</button>
          </div>
        </div>
      </footer>

      {legalModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={() => setLegalModal(null)}>
          <div className="modal-card panel" onClick={(e) => e.stopPropagation()}>
            <div className="panel-head" style={{ padding: 0, marginBottom: 12 }}>
              <h3>{legalModal === 'privacy' ? 'CIVICCARE Privacy Policy' : 'CIVICCARE Terms & Conditions'}</h3>
              <button type="button" className="btn btn-outline" onClick={() => setLegalModal(null)}><X size={15} /></button>
            </div>
            {legalModal === 'privacy' ? (
              <p>CIVICCARE collects citizen account details, complaint descriptions, photographs, and GPS coordinates strictly to process and resolve municipal grievances. Public issue views strip citizen names, email addresses, and phone numbers and round coordinates for privacy protection.</p>
            ) : (
              <p>By submitting complaints on CIVICCARE, users agree to provide truthful civic issue information and lawful photographs. Original citizen evidence and GPS coordinates are locked for audit integrity and cannot be altered by field officers.</p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export function PublicIssuesPage({ platformConfig }) {
  const [overview, setOverview] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api.get('/public/overview')
      .then((res) => setOverview(res?.data || null))
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  return (
    <div className="landing-page-root">
      <LandingNav platformConfig={platformConfig} />
      <main className="container" style={{ paddingTop: 112, paddingBottom: 64 }}>
        <PublicIssuesExplorer
          issues={overview?.publicIssues || []}
          recentResolutions={overview?.recentResolutions || []}
          loading={loading}
        />
      </main>
    </div>
  )
}
