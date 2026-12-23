import { asyncHandler } from '../utils/asyncHandler.js'
import { db } from '../config/db.js'
import { AppError } from '../utils/appError.js'

function sanitizePublicArea(address) {
  if (!address) return 'Municipal Area'
  const parts = String(address).split(',').map((s) => s.trim()).filter(Boolean)
  if (parts.length >= 2) return parts.slice(-2).join(', ')
  return parts[0] || 'Municipal Area'
}

function roundCoord(val) {
  if (val === null || val === undefined || !Number.isFinite(Number(val))) return null
  return Number(Number(val).toFixed(3))
}

export const getPublicOverview = asyncHandler(async (req, res) => {
  const [complaints, departments, registeredCitizens, configRows] = await Promise.all([
    db.complaint.findMany({
      include: {
        department: { select: { id: true, name: true } },
        resolutionReportDetail: { select: { beforeImageUrl: true, afterImageUrl: true, imageUrl: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    }),
    db.department.findMany({
      where: { isActive: true },
      select: { id: true, name: true, description: true, head: true, contactEmail: true, contactPhone: true },
      orderBy: { name: 'asc' },
    }),
    db.user.count({ where: { role: 'CITIZEN', isActive: true } }),
    db.systemSettings.findMany({
      where: {
        key: { in: ['platform_name', 'platform_logo', 'contact_email', 'contact_phone', 'platform_address', 'default_city'] },
        isSecret: false,
      },
    }),
  ])

  const totalComplaints = complaints.length
  const resolvedComplaints = complaints.filter((c) => c.status === 'RESOLVED' && Boolean(c.verifiedAt)).length
  const inProgressComplaints = complaints.filter((c) => c.status === 'IN_PROGRESS').length
  const pendingComplaints = complaints.filter((c) => c.status === 'PENDING').length
  const resolutionRate = totalComplaints > 0 ? Math.round((resolvedComplaints / totalComplaints) * 100) : 0

  const configMap = Object.fromEntries(configRows.map((r) => [r.key, r.value]))

  // Strictly privacy-safe fields only (no citizen name/email/phone/userId or internal remarks)
  const publicIssues = complaints
    .filter((c) => c.status !== 'REJECTED')
    .slice(0, 30)
    .map((c) => {
      const isVerifiedResolved = c.status === 'RESOLVED' && Boolean(c.verifiedAt)
      return {
        id: c.id,
        complaintNumber: c.complaintNumber,
        title: c.title,
        category: c.category,
        status: c.status,
        priority: c.priority,
        area: sanitizePublicArea(c.address),
        lat: roundCoord(c.lat),
        lng: roundCoord(c.lng),
        departmentName: c.department?.name || 'Pending Assignment',
        imageUrl: isVerifiedResolved ? (c.imageUrl || null) : null,
        resolutionImage: isVerifiedResolved ? (c.resolutionImage || c.resolutionReportDetail?.imageUrl || null) : null,
        beforeImageUrl: isVerifiedResolved ? (c.resolutionReportDetail?.beforeImageUrl || c.imageUrl || null) : null,
        afterImageUrl: isVerifiedResolved ? (c.resolutionReportDetail?.afterImageUrl || c.resolutionImage || null) : null,
        verifiedAt: isVerifiedResolved ? c.verifiedAt : null,
        createdAt: c.createdAt,
        resolvedAt: isVerifiedResolved ? c.resolvedAt : null,
      }
    })

  const recentResolutions = publicIssues.filter((i) => i.status === 'RESOLVED' && i.verifiedAt).slice(0, 6)

  res.json({
    success: true,
    data: {
      stats: {
        totalComplaints,
        resolvedComplaints,
        inProgressComplaints,
        pendingComplaints,
        activeDepartments: departments.length,
        registeredCitizens,
        resolutionRate,
      },
      departments,
      recentResolutions,
      publicIssues,
      config: {
        platform_name: configMap.platform_name || 'CIVICCARE',
        platform_logo: configMap.platform_logo || '',
        contact_email: configMap.contact_email || 'support@civiccare.in',
        contact_phone: configMap.contact_phone || '1800 202 2026',
        platform_address: configMap.platform_address || '',
        default_city: configMap.default_city || '',
      },
    },
  })
})

export const verifyComplaintReference = asyncHandler(async (req, res, next) => {
  const ref = String(req.params.reference || '').trim().toUpperCase()
  if (!ref || ref.length < 4) {
    return next(new AppError('Please enter a valid complaint reference number.', 400))
  }

  const complaint = await db.complaint.findUnique({
    where: { complaintNumber: ref },
    include: {
      department: { select: { name: true, contactEmail: true, contactPhone: true } },
      statusHistory: {
        orderBy: { createdAt: 'desc' },
        take: 3,
        select: { status: true, remarks: true, createdAt: true },
      },
    },
  })

  if (!complaint) {
    return next(new AppError(`No complaint found with reference ${ref}.`, 404))
  }

  res.json({
    success: true,
    data: {
      verification: {
        complaintNumber: complaint.complaintNumber,
        title: complaint.title,
        category: complaint.category,
        status: complaint.status,
        priority: complaint.priority,
        area: sanitizePublicArea(complaint.address),
        departmentName: complaint.department?.name || 'Awaiting Assignment',
        departmentEmail: complaint.department?.contactEmail || null,
        latestUpdate: complaint.statusHistory?.[0]?.remarks || complaint.remarks || 'Registered in system.',
        createdAt: complaint.createdAt,
        updatedAt: complaint.updatedAt,
        resolvedAt: complaint.resolvedAt,
      },
    },
  })
})
