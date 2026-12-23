import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { MapContainer, TileLayer, Marker, useMapEvents } from 'react-leaflet'
import L from 'leaflet'
import { Building2, Camera, ImageOff } from 'lucide-react'
import { getToken, resolveUploadUrl } from '../api.js'

export function formatStatus(status, pendingVerification = false) {
  if (pendingVerification) return 'Pending Verification'
  if (!status) return 'Pending'
  const upper = String(status).toUpperCase()
  if (upper === 'PENDING_VERIFICATION') return 'Pending Verification'
  if (upper === 'IN_PROGRESS' || upper === 'IN PROGRESS') return 'In Progress'
  if (upper === 'RESOLVED') return 'Resolved'
  if (upper === 'REJECTED') return 'Rejected'
  return 'Pending'
}

export function formatPriority(priority) {
  if (!priority) return 'Medium'
  const upper = String(priority).toUpperCase()
  if (upper === 'HIGH') return 'High'
  if (upper === 'LOW') return 'Low'
  return 'Medium'
}

export function formatDate(dateVal) {
  if (!dateVal) return '—'
  const d = new Date(dateVal)
  if (Number.isNaN(d.getTime())) return String(dateVal)
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

export function formatDateTime(dateVal) {
  if (!dateVal) return '—'
  const d = new Date(dateVal)
  if (Number.isNaN(d.getTime())) return String(dateVal)
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function sanitizeCsvCell(value) {
  const str = String(value ?? '')
  const trimmedLeading = str.replace(/^[ \t\r\n]+/, '')
  const neutralized = /^[=+\-@\t\r]/.test(str) || /^[=+\-@]/.test(trimmedLeading) ? `'${str}` : str
  return `"${neutralized.replaceAll('"', '""')}"`
}

export function dataUrlToFile(dataUrl, filename = 'capture.jpg') {
  const arr = dataUrl.split(',')
  const mimeMatch = arr[0].match(/:(.*?);/)
  const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg'
  const bstr = atob(arr[1])
  let n = bstr.length
  const u8arr = new Uint8Array(n)
  while (n--) {
    u8arr[n] = bstr.charCodeAt(n)
  }
  return new File([u8arr], filename, { type: mime })
}

export const markerIcon = (status) => {
  const label = formatStatus(status).toLowerCase().replaceAll(' ', '-')
  return L.divIcon({
    className: '',
    html: `<div class="map-marker ${label}"><span></span></div>`,
    iconSize: [34, 34],
    iconAnchor: [17, 34],
    popupAnchor: [0, -34],
  })
}

export function StatusBadge({ status, pendingVerification = false }) {
  const label = formatStatus(status, pendingVerification)
  return (
    <span className={`status-badge ${label.toLowerCase().replaceAll(' ', '-')}`}>
      <i />{label}
    </span>
  )
}

export function PriorityBadge({ priority }) {
  const label = formatPriority(priority)
  return <span className={`priority-badge ${label.toLowerCase()}`}>{label}</span>
}

export function AuthImage({ src, alt = '', className = '', fallback = null }) {
  const resolved = resolveUploadUrl(src)
  const [blobUrl, setBlobUrl] = useState('')
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    setFailed(false)
    if (!resolved) {
      setBlobUrl('')
      return undefined
    }
    if (resolved.startsWith('data:') || resolved.startsWith('blob:')) {
      setBlobUrl(resolved)
      return undefined
    }

    const isProtectedUpload = resolved.includes('/uploads/')
    const token = getToken()
    if (!isProtectedUpload || !token) {
      setBlobUrl(resolved)
      return undefined
    }

    let active = true
    let createdUrl = ''
    fetch(resolved, {
      credentials: 'include',
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => {
        if (!res.ok) throw new Error('Image fetch failed')
        return res.blob()
      })
      .then((blob) => {
        if (!active) return
        createdUrl = URL.createObjectURL(blob)
        setBlobUrl(createdUrl)
      })
      .catch(() => {
        if (active) setFailed(true)
      })

    return () => {
      active = false
      if (createdUrl) URL.revokeObjectURL(createdUrl)
    }
  }, [resolved])

  if (!resolved || failed) {
    return fallback || (
      <div className={`auth-image-fallback ${className}`} role="img" aria-label={alt || 'Image unavailable'}>
        <ImageOff size={18} />
        <span>Image unavailable</span>
      </div>
    )
  }

  return (
    <img
      src={blobUrl || undefined}
      alt={alt}
      className={className}
      onError={() => setFailed(true)}
    />
  )
}

export function Brand({ light = false, platformConfig = null }) {
  const name = platformConfig?.platform_name || 'CIVICCARE'
  const logo = platformConfig?.platform_logo ? resolveUploadUrl(platformConfig.platform_logo) : ''
  const first = name.slice(0, 5)
  const rest = name.slice(5)

  return (
    <Link className={`brand ${light ? 'light' : ''}`} to="/">
      <span className="brand-mark">
        {logo ? <img src={logo} alt={name} className="brand-logo-img" /> : <Building2 size={21} />}
      </span>
      <span>{first}<span>{rest}</span></span>
    </Link>
  )
}

function MapClickHandler({ onSelect }) {
  useMapEvents({
    click(e) {
      onSelect({ lat: e.latlng.lat, lng: e.latlng.lng })
    },
  })
  return null
}

const DEFAULT_BROWSE_CENTER = [20.5937, 78.9629]

export function MapPicker({
  position,
  setPosition,
  interactive = false,
  status = 'In Progress',
  secondaryPosition = null,
}) {
  const hasValidPosition =
    position !== null &&
    position !== undefined &&
    position.lat !== '' &&
    position.lng !== '' &&
    Number.isFinite(Number(position.lat)) &&
    Number.isFinite(Number(position.lng))

  const center = hasValidPosition
    ? [Number(position.lat), Number(position.lng)]
    : DEFAULT_BROWSE_CENTER
  const zoom = hasValidPosition ? 15 : 5

  const hasSecondary =
    secondaryPosition !== null &&
    secondaryPosition !== undefined &&
    secondaryPosition.lat !== '' &&
    secondaryPosition.lng !== '' &&
    Number.isFinite(Number(secondaryPosition.lat)) &&
    Number.isFinite(Number(secondaryPosition.lng))

  return (
    <MapContainer center={center} zoom={zoom} scrollWheelZoom={interactive} className="leaflet-form-map">
      <TileLayer attribution="&copy; OpenStreetMap" url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
      {interactive && setPosition && <MapClickHandler onSelect={setPosition} />}
      {hasValidPosition && (
        <Marker position={[Number(position.lat), Number(position.lng)]} icon={markerIcon(status)} />
      )}
      {hasSecondary && (
        <Marker position={[Number(secondaryPosition.lat), Number(secondaryPosition.lng)]} icon={markerIcon('Resolved')} />
      )}
    </MapContainer>
  )
}

export function CameraCapture({ onCapture, onCancel }) {
  const videoRef = useRef(null)
  const canvasRef = useRef(null)
  const streamRef = useRef(null)
  const [devices, setDevices] = useState([])
  const [deviceId, setDeviceId] = useState('')
  const [error, setError] = useState('')

  async function startCamera(preferredId = '') {
    try {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop())
      }
      const constraints = {
        video: preferredId ? { deviceId: { exact: preferredId } } : { facingMode: { ideal: 'environment' } },
        audio: false,
      }
      const media = await navigator.mediaDevices.getUserMedia(constraints)
      streamRef.current = media
      if (videoRef.current) videoRef.current.srcObject = media
      const cameras = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput')
      setDevices(cameras)
      if (!preferredId && cameras.length) setDeviceId(cameras[0].deviceId)
      setError('')
    } catch {
      setError('Camera permission was denied or no camera is available.')
    }
  }

  useEffect(() => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Camera capture is not supported by this browser.')
      return undefined
    }
    startCamera()
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop())
      }
    }
  }, [])

  function capture() {
    const video = videoRef.current
    const canvas = canvasRef.current
    if (!video || !canvas || !video.videoWidth) return
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height)
    onCapture(canvas.toDataURL('image/jpeg', 0.88), 'CAMERA_CAPTURE')
  }

  function switchCamera() {
    if (devices.length < 2) return
    const current = devices.findIndex((d) => d.deviceId === deviceId)
    const next = devices[(current + 1) % devices.length]
    setDeviceId(next.deviceId)
    startCamera(next.deviceId)
  }

  return (
    <div className="camera-panel">
      <div className="camera-preview"><video ref={videoRef} autoPlay playsInline muted /></div>
      {error && <div className="form-error">{error}</div>}
      <canvas ref={canvasRef} hidden />
      <div className="camera-actions">
        {devices.length > 1 && <button type="button" className="btn btn-outline" onClick={switchCamera}>Switch Camera</button>}
        <button type="button" className="btn btn-primary" onClick={capture}><Camera size={17} />Capture Photo</button>
        <button type="button" className="btn btn-outline" onClick={onCancel}>Cancel</button>
      </div>
    </div>
  )
}
