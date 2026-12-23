import { AppError } from '../utils/appError.js'
import { asyncHandler } from '../utils/asyncHandler.js'
import { db } from '../config/db.js'
import { logAudit } from '../services/audit.service.js'
import { createNotification } from '../services/notification.service.js'
import { UUID_REGEX, isClosedStatus } from '../utils/security.js'

async function findAuthorizedComplaint(idOrNum, officerUserId) {
  const where = UUID_REGEX.test(idOrNum) ? { id: idOrNum } : { complaintNumber: String(idOrNum).toUpperCase() }
  const complaint = await db.complaint.findUnique({ where })
  if (!complaint) throw new AppError('Complaint not found.', 404)
  if (complaint.assignedOfficerId !== officerUserId) {
    throw new AppError('You are not authorized to access or update this complaint.', 403)
  }
  return complaint
}

function attachPendingVerification(complaint) {
  if (!complaint) return complaint
  return {
    ...complaint,
    pendingVerification: Boolean(
      complaint.status === 'IN_PROGRESS' &&
      complaint.resolutionSubmittedAt &&
      !complaint.verifiedAt
    ),
  }
}

export const getOfficerProfile = asyncHandler(async (req, res, next) => {
  const officer = await db.officerProfile.findUnique({
    where: { userId: req.user.id },
    include: {
      department: true,
      user: { select: { id: true, name: true, email: true, phone: true, avatar: true, lastLoginAt: true } },
    },
  })
  if (!officer) {
    return next(new AppError('Officer profile not found.', 404))
  }
  res.json({ success: true, data: { officer } })
})

export const updateOfficerAvailability = asyncHandler(async (req, res) => {
  const { availabilityStatus } = req.body
  const officer = await db.officerProfile.update({
    where: { userId: req.user.id },
    data: { availabilityStatus },
    include: { department: true },
  })
  await logAudit({
    userId: req.user.id,
    action: 'OFFICER_AVAILABILITY_UPDATE',
    entity: 'OfficerProfile',
    entityId: officer.id,
    details: { availabilityStatus },
    ipAddress: req.ip,
    userAgent: req.get('User-Agent'),
  })
  res.json({ success: true, message: 'Availability updated', data: { officer } })
})

export const getMyAssignedComplaints = asyncHandler(async (req, res) => {
  const { status, category, priority, query, page = 1, limit = 50 } = req.query
  const where = { assignedOfficerId: req.user.id }
  if (status && status !== 'ALL') where.status = status
  if (category && category !== 'ALL') where.category = category
  if (priority && priority !== 'ALL') where.priority = priority
  if (query) {
    where.OR = [
      { complaintNumber: { contains: String(query), mode: 'insensitive' } },
      { title: { contains: String(query), mode: 'insensitive' } },
      { address: { contains: String(query), mode: 'insensitive' } },
    ]
  }

  const pageNum = Math.max(1, parseInt(page, 10) || 1)
  const limitNum = Math.min(200, Math.max(1, parseInt(limit, 10) || 50))

  const [complaints, total] = await Promise.all([
    db.complaint.findMany({
      where,
      include: {
        department: true,
        citizen: { select: { id: true, name: true } },
        assignment: true,
        images: true,
        resolutionReportDetail: true,
      },
      orderBy: { createdAt: 'desc' },
      skip: (pageNum - 1) * limitNum,
      take: limitNum,
    }),
    db.complaint.count({ where }),
  ])

  res.json({
    success: true,
    data: {
      complaints: complaints.map(attachPendingVerification),
      pagination: { page: pageNum, limit: limitNum, total, pages: Math.max(1, Math.ceil(total / limitNum)) },
    },
  })
})

export const acceptAssignment = asyncHandler(async (req, res, next) => {
  const complaint = await findAuthorizedComplaint(req.params.id, req.user.id)
  if (isClosedStatus(complaint.status)) {
    return next(new AppError(`Cannot accept a ${complaint.status.toLowerCase()} complaint.`, 400))
  }
  if (complaint.acceptedAt) {
    return next(new AppError('This assignment has already been accepted.', 409))
  }
  const now = new Date()

  const updated = await db.$transaction(async (tx) => {
    const record = await tx.complaint.update({
      where: { id: complaint.id },
      data: {
        acceptedAt: now,
        status: complaint.status === 'PENDING' ? 'IN_PROGRESS' : complaint.status,
        remarks: 'Officer accepted assignment and scheduled field inspection.',
      },
      include: { department: true },
    })

    await tx.complaintAssignment.updateMany({
      where: { complaintId: complaint.id, officerId: req.user.id },
      data: { acceptedAt: now },
    })

    await tx.complaintStatusHistory.create({
      data: {
        complaintId: complaint.id,
        status: record.status,
        changedBy: req.user.id,
        remarks: 'Officer accepted assignment.',
      },
    })

    return record
  })

  await createNotification({
    userId: complaint.citizenId,
    type: 'ASSIGNMENT_ACCEPTED',
    title: 'Officer Assigned & Accepted',
    message: `Field officer accepted your complaint ${complaint.complaintNumber}.`,
    relatedId: complaint.id,
    relatedType: 'Complaint',
  })

  await logAudit({
    userId: req.user.id,
    action: 'OFFICER_ACCEPT_ASSIGNMENT',
    entity: 'Complaint',
    entityId: complaint.id,
    ipAddress: req.ip,
    userAgent: req.get('User-Agent'),
  })

  res.json({ success: true, message: 'Assignment accepted', data: { complaint: attachPendingVerification(updated) } })
})

export const startWork = asyncHandler(async (req, res, next) => {
  const complaint = await findAuthorizedComplaint(req.params.id, req.user.id)
  if (isClosedStatus(complaint.status)) {
    return next(new AppError(`Cannot start work on a ${complaint.status.toLowerCase()} complaint.`, 400))
  }
  if (complaint.startedAt) {
    return next(new AppError('Field work has already been started for this complaint.', 409))
  }
  const { remarks } = req.body || {}
  const now = new Date()

  const updated = await db.$transaction(async (tx) => {
    const record = await tx.complaint.update({
      where: { id: complaint.id },
      data: {
        acceptedAt: complaint.acceptedAt || now,
        startedAt: now,
        status: 'IN_PROGRESS',
        ...(remarks ? { officerRemarks: remarks, remarks } : {}),
      },
      include: { department: true },
    })

    await tx.complaintStatusHistory.create({
      data: {
        complaintId: complaint.id,
        status: 'IN_PROGRESS',
        changedBy: req.user.id,
        remarks: remarks || 'Field work started by assigned officer.',
      },
    })

    return record
  })

  await createNotification({
    userId: complaint.citizenId,
    type: 'COMPLAINT_IN_PROGRESS',
    title: 'Work Started on Complaint',
    message: `Work has started on complaint ${complaint.complaintNumber}.`,
    relatedId: complaint.id,
    relatedType: 'Complaint',
  })

  await logAudit({
    userId: req.user.id,
    action: 'OFFICER_START_WORK',
    entity: 'Complaint',
    entityId: complaint.id,
    ipAddress: req.ip,
    userAgent: req.get('User-Agent'),
  })

  res.json({ success: true, message: 'Work started', data: { complaint: attachPendingVerification(updated) } })
})

export const addInspectionUpdate = asyncHandler(async (req, res, next) => {
  const complaint = await findAuthorizedComplaint(req.params.id, req.user.id)
  if (isClosedStatus(complaint.status)) {
    return next(new AppError(`Cannot add inspection updates to a ${complaint.status.toLowerCase()} complaint.`, 400))
  }
  if (complaint.resolutionSubmittedAt && !complaint.verifiedAt) {
    return next(new AppError('Resolution is currently pending administrator verification. Wait for approval or reopen.', 409))
  }

  const { inspectionRemarks, officerRemarks, imageType = 'INSPECTION' } = req.body
  const files = req.files || []
  const allowedType = ['INSPECTION', 'BEFORE', 'AFTER'].includes(imageType) ? imageType : 'INSPECTION'

  const updated = await db.$transaction(async (tx) => {
    for (const file of files) {
      await tx.complaintImage.create({
        data: {
          complaintId: complaint.id,
          url: `/uploads/${file.filename}`,
          type: allowedType,
          uploadedBy: req.user.id,
        },
      })
    }

    const record = await tx.complaint.update({
      where: { id: complaint.id },
      data: {
        ...(inspectionRemarks !== undefined && { inspectionRemarks }),
        ...(officerRemarks !== undefined && { officerRemarks, remarks: officerRemarks }),
        status: complaint.status === 'PENDING' ? 'IN_PROGRESS' : complaint.status,
      },
      include: { images: true, department: true },
    })

    await tx.complaintStatusHistory.create({
      data: {
        complaintId: complaint.id,
        status: record.status,
        changedBy: req.user.id,
        remarks: inspectionRemarks || officerRemarks || `Uploaded ${files.length} ${allowedType.toLowerCase()} photo(s).`,
      },
    })

    return record
  })

  await createNotification({
    userId: complaint.citizenId,
    type: 'INSPECTION_UPDATE',
    title: 'Inspection Update Added',
    message: `Field officer added an inspection update for complaint ${complaint.complaintNumber}.`,
    relatedId: complaint.id,
    relatedType: 'Complaint',
  })

  await logAudit({
    userId: req.user.id,
    action: 'OFFICER_INSPECTION_UPDATE',
    entity: 'Complaint',
    entityId: complaint.id,
    details: { imageCount: files.length, imageType: allowedType },
    ipAddress: req.ip,
    userAgent: req.get('User-Agent'),
  })

  res.json({ success: true, message: 'Inspection update saved', data: { complaint: attachPendingVerification(updated) } })
})

export const submitResolution = asyncHandler(async (req, res, next) => {
  const complaint = await findAuthorizedComplaint(req.params.id, req.user.id)
  if (isClosedStatus(complaint.status)) {
    return next(new AppError(`Complaint is already ${complaint.status.toLowerCase()}.`, 400))
  }
  if (complaint.resolutionSubmittedAt && !complaint.verifiedAt) {
    return next(new AppError('A resolution report has already been submitted and is pending administrator verification.', 409))
  }

  const { description, locationLat, locationLng, locationAccuracy } = req.body

  const files = req.files || {}
  const resFile = files.resolutionImage?.[0]
  const beforeFile = files.beforeImage?.[0]
  const afterFile = files.afterImage?.[0]

  const resolutionImage = resFile
    ? `/uploads/${resFile.filename}`
    : (afterFile ? `/uploads/${afterFile.filename}` : complaint.resolutionImage || null)
  const beforeImageUrl = beforeFile ? `/uploads/${beforeFile.filename}` : null
  const afterImageUrl = afterFile ? `/uploads/${afterFile.filename}` : resolutionImage

  const now = new Date()
  const latVal = locationLat !== undefined && locationLat !== '' && locationLat !== null ? Number(locationLat) : null
  const lngVal = locationLng !== undefined && locationLng !== '' && locationLng !== null ? Number(locationLng) : null
  const accVal = locationAccuracy !== undefined && locationAccuracy !== '' && locationAccuracy !== null ? Number(locationAccuracy) : null

  // CRITICAL: Officers CANNOT mark a complaint officially RESOLVED.
  // Status stays IN_PROGRESS with resolutionSubmittedAt set until ADMIN verifies.
  // Original citizen lat/lng/accuracy/imageUrl are NEVER overwritten.
  const updated = await db.$transaction(async (tx) => {
    const record = await tx.complaint.update({
      where: { id: complaint.id },
      data: {
        status: 'IN_PROGRESS',
        acceptedAt: complaint.acceptedAt || now,
        startedAt: complaint.startedAt || now,
        remarks: 'Resolution submitted by field officer and awaiting municipal administrator verification.',
        officerRemarks: description.trim(),
        resolutionReport: description.trim(),
        resolutionImage,
        resolutionLocationLat: latVal,
        resolutionLocationLng: lngVal,
        resolutionLocationAccuracy: accVal,
        resolutionSubmittedAt: now,
        verifiedAt: null,
        verifiedBy: null,
        resolvedAt: null,
      },
      include: { department: true },
    })

    await tx.resolutionReport.upsert({
      where: { complaintId: complaint.id },
      update: {
        officerId: req.user.id,
        description: description.trim(),
        imageUrl: resolutionImage,
        beforeImageUrl,
        afterImageUrl,
        locationLat: latVal,
        locationLng: lngVal,
        locationAccuracy: accVal,
        submittedAt: now,
      },
      create: {
        complaintId: complaint.id,
        officerId: req.user.id,
        description: description.trim(),
        imageUrl: resolutionImage,
        beforeImageUrl,
        afterImageUrl,
        locationLat: latVal,
        locationLng: lngVal,
        locationAccuracy: accVal,
        submittedAt: now,
      },
    })

    const imageRecords = []
    if (resolutionImage && resFile) {
      imageRecords.push({ complaintId: complaint.id, url: resolutionImage, type: 'RESOLUTION', uploadedBy: req.user.id })
    }
    if (beforeFile) {
      imageRecords.push({ complaintId: complaint.id, url: beforeImageUrl, type: 'BEFORE', uploadedBy: req.user.id })
    }
    if (afterFile) {
      imageRecords.push({ complaintId: complaint.id, url: afterImageUrl, type: 'AFTER', uploadedBy: req.user.id })
    }
    if (imageRecords.length) {
      await tx.complaintImage.createMany({ data: imageRecords })
    }

    await tx.complaintStatusHistory.create({
      data: {
        complaintId: complaint.id,
        status: 'IN_PROGRESS',
        changedBy: req.user.id,
        remarks: `Resolution submitted for administrator verification: ${description.trim()}`,
      },
    })

    return record
  })

  await createNotification({
    userId: complaint.citizenId,
    type: 'RESOLUTION_SUBMITTED',
    title: 'Resolution Submitted for Review',
    message: `Field officer submitted a resolution report for ${complaint.complaintNumber}. It is awaiting municipal verification.`,
    relatedId: complaint.id,
    relatedType: 'Complaint',
  })

  const admins = await db.user.findMany({ where: { role: 'ADMIN', isActive: true }, select: { id: true } })
  for (const admin of admins) {
    await createNotification({
      userId: admin.id,
      type: 'RESOLUTION_PENDING_VERIFICATION',
      title: 'Resolution Pending Verification',
      message: `${complaint.complaintNumber} resolution was submitted by an officer and requires your approval.`,
      relatedId: complaint.id,
      relatedType: 'Complaint',
    })
  }

  await logAudit({
    userId: req.user.id,
    action: 'OFFICER_SUBMIT_RESOLUTION',
    entity: 'Complaint',
    entityId: complaint.id,
    details: { hasLocation: Boolean(latVal !== null && lngVal !== null) },
    ipAddress: req.ip,
    userAgent: req.get('User-Agent'),
  })

  res.json({
    success: true,
    message: 'Resolution report submitted for administrator verification.',
    data: { complaint: attachPendingVerification(updated) },
  })
})

export const getOfficerDashboardStats = asyncHandler(async (req, res) => {
  const [complaints, recentHistory] = await Promise.all([
    db.complaint.findMany({
      where: { assignedOfficerId: req.user.id },
      include: { department: true, citizen: { select: { id: true, name: true } } },
      orderBy: { createdAt: 'desc' },
    }),
    db.complaintStatusHistory.findMany({
      where: {
        OR: [
          { changedBy: req.user.id },
          { complaint: { assignedOfficerId: req.user.id } },
        ],
      },
      include: { complaint: { select: { complaintNumber: true, title: true } } },
      orderBy: { createdAt: 'desc' },
      take: 8,
    }),
  ])

  const stats = {
    total: complaints.length,
    newAssignments: complaints.filter((c) => !c.acceptedAt && !isClosedStatus(c.status)).length,
    pending: complaints.filter((c) => c.status === 'PENDING').length,
    inProgress: complaints.filter((c) => c.status === 'IN_PROGRESS').length,
    pendingVerification: complaints.filter((c) => c.status === 'IN_PROGRESS' && c.resolutionSubmittedAt && !c.verifiedAt).length,
    resolved: complaints.filter((c) => c.status === 'RESOLVED').length,
    highPriority: complaints.filter((c) => c.priority === 'HIGH').length,
  }

  const workloadByCategory = Object.entries(
    complaints.reduce((acc, c) => {
      acc[c.category] = (acc[c.category] || 0) + 1
      return acc
    }, {})
  ).map(([name, value]) => ({ name, value }))

  const workloadByStatus = [
    { name: 'Pending', value: stats.pending },
    { name: 'In Progress', value: stats.inProgress },
    { name: 'Pending Verification', value: stats.pendingVerification },
    { name: 'Resolved', value: stats.resolved },
  ]

  res.json({
    success: true,
    data: {
      stats,
      workloadByCategory,
      workloadByStatus,
      recentComplaints: complaints.slice(0, 5).map(attachPendingVerification),
      recentActivity: recentHistory,
    },
  })
})
