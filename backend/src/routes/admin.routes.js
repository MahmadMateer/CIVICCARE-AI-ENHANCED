import { Router } from 'express'
import bcrypt from 'bcryptjs'
import { authenticate, authorize } from '../middleware/auth.middleware.js'
import { validate } from '../middleware/validate.middleware.js'
import {
  assignComplaintSchema,
  createOfficerSchema,
  updateOfficerSchema,
  userStatusSchema,
  verifyComplaintSchema,
} from '../validators/index.js'
import { db } from '../config/db.js'
import { asyncHandler } from '../utils/asyncHandler.js'
import { AppError } from '../utils/appError.js'
import { logAudit } from '../services/audit.service.js'
import { createNotification } from '../services/notification.service.js'
import { isClosedStatus, isValidUuid, validateComplaintTransition } from '../utils/security.js'

const router = Router()

router.use(authenticate, authorize('ADMIN'))

function withPendingFlag(c) {
  return {
    ...c,
    pendingVerification: Boolean(c.status === 'IN_PROGRESS' && c.resolutionSubmittedAt && !c.verifiedAt),
  }
}

router.get('/dashboard-stats', asyncHandler(async (req, res) => {
  const [complaints, citizens, officers, departments] = await Promise.all([
    db.complaint.findMany({
      select: {
        status: true,
        createdAt: true,
        resolvedAt: true,
        assignedOfficerId: true,
        resolutionSubmittedAt: true,
        verifiedAt: true,
      },
    }),
    db.user.count({ where: { role: 'CITIZEN' } }),
    db.user.count({ where: { role: 'OFFICER' } }),
    db.department.count(),
  ])

  const resolvedTimes = complaints
    .filter((c) => c.resolvedAt && c.createdAt)
    .map((c) => (new Date(c.resolvedAt).getTime() - new Date(c.createdAt).getTime()) / (1000 * 60 * 60 * 24))
  const avgResolutionTime = resolvedTimes.length
    ? Number((resolvedTimes.reduce((a, b) => a + b, 0) / resolvedTimes.length).toFixed(1))
    : 0

  const stats = {
    totalComplaints: complaints.length,
    newComplaints: complaints.filter((c) => c.status === 'PENDING' && !c.assignedOfficerId).length,
    assigned: complaints.filter((c) => Boolean(c.assignedOfficerId) && !isClosedStatus(c.status)).length,
    pending: complaints.filter((c) => c.status === 'PENDING').length,
    inProgress: complaints.filter((c) => c.status === 'IN_PROGRESS').length,
    pendingVerification: complaints.filter((c) => c.status === 'IN_PROGRESS' && c.resolutionSubmittedAt && !c.verifiedAt).length,
    resolved: complaints.filter((c) => c.status === 'RESOLVED').length,
    rejected: complaints.filter((c) => c.status === 'REJECTED').length,
    totalCitizens: citizens,
    totalOfficers: officers,
    totalDepartments: departments,
    avgResolutionTime,
  }
  res.json({ success: true, data: { stats } })
}))

router.get('/complaints', asyncHandler(async (req, res) => {
  const { page = 1, limit = 50, status, category, departmentId, priority, query, pendingVerification } = req.query
  const where = {}
  if (pendingVerification === 'true') {
    where.status = 'IN_PROGRESS'
    where.resolutionSubmittedAt = { not: null }
    where.verifiedAt = null
  } else if (status && status !== 'ALL') {
    where.status = status
  }
  if (category && category !== 'ALL') where.category = category
  if (departmentId && departmentId !== 'ALL') where.departmentId = departmentId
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
        citizen: { select: { id: true, name: true, email: true } },
        assignedOfficer: { select: { id: true, name: true } },
        feedback: true,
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
      complaints: complaints.map(withPendingFlag),
      pagination: { page: pageNum, limit: limitNum, total, pages: Math.max(1, Math.ceil(total / limitNum)) },
    },
  })
}))

router.get('/officers', asyncHandler(async (req, res) => {
  const [officers, complaints] = await Promise.all([
    db.officerProfile.findMany({
      include: {
        user: { select: { id: true, name: true, email: true, phone: true, isActive: true, lastLoginAt: true } },
        department: true,
      },
      orderBy: { createdAt: 'desc' },
    }),
    db.complaint.findMany({
      where: { assignedOfficerId: { not: null } },
      select: { assignedOfficerId: true, status: true },
    }),
  ])

  const enriched = officers.map((off) => {
    const mine = complaints.filter((c) => c.assignedOfficerId === off.userId)
    return {
      ...off,
      workload: {
        total: mine.length,
        pending: mine.filter((c) => c.status === 'PENDING').length,
        inProgress: mine.filter((c) => c.status === 'IN_PROGRESS').length,
        resolved: mine.filter((c) => c.status === 'RESOLVED').length,
      },
    }
  })

  res.json({ success: true, data: { officers: enriched } })
}))

router.post('/officers', validate(createOfficerSchema), asyncHandler(async (req, res, next) => {
  const { name, email, password, phone, departmentId, designation, employeeId, area, isActive, permissions } = req.body
  const normalizedEmail = email.toLowerCase()
  const existing = await db.user.findUnique({ where: { email: normalizedEmail } })
  if (existing) {
    return next(new AppError('Email already in use.', 409))
  }

  const dept = await db.department.findUnique({ where: { id: departmentId } })
  if (!dept || !dept.isActive) {
    return next(new AppError('Selected department not found or inactive.', 404))
  }

  if (!password) {
    return next(new AppError('A strong initial password (min 8 characters) is required when provisioning an officer.', 400))
  }

  const empId = employeeId || `EMP-${Math.floor(1000 + Math.random() * 9000)}`
  const existingEmp = await db.officerProfile.findUnique({ where: { employeeId: empId } })
  if (existingEmp) {
    return next(new AppError('Employee ID already exists.', 409))
  }

  const passwordHash = await bcrypt.hash(password, 10)
  const { user, officerProfile } = await db.$transaction(async (tx) => {
    const createdUser = await tx.user.create({
      data: { email: normalizedEmail, passwordHash, name, phone: phone || null, role: 'OFFICER', isActive: isActive !== false, emailVerified: true },
    })
    const createdProfile = await tx.officerProfile.create({
      data: {
        userId: createdUser.id,
        employeeId: empId,
        departmentId,
        designation: designation || 'Field Officer',
        area: area || null,
        isActive: isActive !== false,
        permissions: permissions || { canAccept: true, canInspect: true, canResolve: true, canReassign: false },
      },
      include: { department: true, user: { select: { id: true, name: true, email: true, phone: true, isActive: true } } },
    })
    await tx.userSettings.create({ data: { userId: createdUser.id } })
    return { user: createdUser, officerProfile: createdProfile }
  })

  await logAudit({
    userId: req.user.id,
    action: 'OFFICER_CREATE',
    entity: 'OfficerProfile',
    entityId: officerProfile.id,
    details: { email: normalizedEmail, employeeId: empId, departmentId },
    ipAddress: req.ip,
    userAgent: req.get('User-Agent'),
  })

  res.status(201).json({ success: true, message: 'Officer registered successfully', data: { officer: officerProfile, userId: user.id } })
}))

router.put('/officers/:id', validate(updateOfficerSchema), asyncHandler(async (req, res, next) => {
  const { id } = req.params
  const { name, email, phone, departmentId, designation, employeeId, area, availabilityStatus, isActive, permissions } = req.body
  const officer = await db.officerProfile.findUnique({ where: { id } })
  if (!officer) {
    return next(new AppError('Officer not found.', 404))
  }

  const updatedProfile = await db.$transaction(async (tx) => {
    const profile = await tx.officerProfile.update({
      where: { id },
      data: {
        ...(departmentId && { departmentId }),
        ...(designation && { designation }),
        ...(employeeId && { employeeId }),
        ...(area !== undefined && { area }),
        ...(availabilityStatus && { availabilityStatus }),
        ...(isActive !== undefined && { isActive }),
        ...(permissions !== undefined && { permissions }),
      },
      include: { department: true },
    })
    if (name || email || phone !== undefined || isActive !== undefined) {
      await tx.user.update({
        where: { id: officer.userId },
        data: {
          ...(name && { name }),
          ...(email && { email: email.toLowerCase() }),
          ...(phone !== undefined && { phone: phone || null }),
          ...(isActive !== undefined && { isActive }),
        },
      })
    }
    if (isActive === false) {
      await tx.session.updateMany({ where: { userId: officer.userId }, data: { isRevoked: true } })
    }
    return profile
  })

  await logAudit({
    userId: req.user.id,
    action: 'OFFICER_UPDATE',
    entity: 'OfficerProfile',
    entityId: id,
    details: { departmentId, isActive, designation },
    ipAddress: req.ip,
    userAgent: req.get('User-Agent'),
  })
  res.json({ success: true, message: 'Officer updated', data: { officer: updatedProfile } })
}))

router.get('/officers/:id/activity', asyncHandler(async (req, res, next) => {
  if (!isValidUuid(req.params.id)) return next(new AppError('Invalid officer identifier.', 400))
  const officer = await db.officerProfile.findUnique({
    where: { id: req.params.id },
    include: { user: { select: { id: true, name: true, email: true } }, department: true },
  })
  if (!officer) return next(new AppError('Officer not found.', 404))

  const [history, assignedComplaints] = await Promise.all([
    db.complaintStatusHistory.findMany({
      where: { changedBy: officer.userId },
      include: { complaint: { select: { id: true, complaintNumber: true, title: true, status: true } } },
      orderBy: { createdAt: 'desc' },
      take: 25,
    }),
    db.complaint.findMany({
      where: { assignedOfficerId: officer.userId },
      select: { id: true, complaintNumber: true, title: true, status: true, priority: true, createdAt: true, resolvedAt: true },
      orderBy: { createdAt: 'desc' },
      take: 25,
    }),
  ])

  res.json({ success: true, data: { officer, history, assignedComplaints } })
}))

router.get('/users', asyncHandler(async (req, res) => {
  const users = await db.user.findMany({
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      role: true,
      isActive: true,
      createdAt: true,
      lastLoginAt: true,
      _count: { select: { complaints: true, complaintsAssigned: true } },
    },
    orderBy: { createdAt: 'desc' },
  })
  res.json({ success: true, data: { users } })
}))

router.patch('/users/:id/status', validate(userStatusSchema), asyncHandler(async (req, res, next) => {
  const { id } = req.params
  const { isActive } = req.body
  if (id === req.user.id && isActive === false) {
    return next(new AppError('You cannot deactivate your own administrator account.', 400))
  }

  const user = await db.$transaction(async (tx) => {
    const updated = await tx.user.update({
      where: { id },
      data: { isActive: Boolean(isActive) },
      select: { id: true, name: true, email: true, role: true, isActive: true },
    })
    if (updated.role === 'OFFICER') {
      await tx.officerProfile.updateMany({ where: { userId: id }, data: { isActive: Boolean(isActive) } })
    }
    if (!isActive) {
      await tx.session.updateMany({ where: { userId: id }, data: { isRevoked: true } })
    }
    return updated
  })

  await logAudit({
    userId: req.user.id,
    action: 'USER_STATUS_CHANGE',
    entity: 'User',
    entityId: id,
    details: { isActive: Boolean(isActive) },
    ipAddress: req.ip,
    userAgent: req.get('User-Agent'),
  })
  res.json({ success: true, message: 'User status updated', data: { user } })
}))

router.post('/complaints/:id/assign', validate(assignComplaintSchema), asyncHandler(async (req, res, next) => {
  const { id } = req.params
  const officerId = req.body.officerId || undefined
  const departmentId = req.body.departmentId || undefined
  const { priority, status, remarks, internalRemarks } = req.body

  const complaint = await db.complaint.findUnique({ where: { id } })
  if (!complaint) {
    return next(new AppError('Complaint not found.', 404))
  }
  if (isClosedStatus(complaint.status)) {
    return next(new AppError(`Cannot reassign or modify a closed (${complaint.status.toLowerCase()}) complaint.`, 400))
  }

  let resolvedDeptId = departmentId || complaint.departmentId
  if (departmentId) {
    const dept = await db.department.findUnique({ where: { id: departmentId } })
    if (!dept || !dept.isActive) return next(new AppError('Selected department not found or inactive.', 404))
  }

  if (officerId) {
    const officer = await db.officerProfile.findUnique({ where: { userId: officerId } })
    if (!officer || !officer.isActive) return next(new AppError('Selected officer was not found or is inactive.', 404))
    if (!departmentId && !resolvedDeptId) resolvedDeptId = officer.departmentId
  }

  const nextStatus = status || (officerId && complaint.status === 'PENDING' ? 'IN_PROGRESS' : complaint.status)
  if (status) {
    const check = validateComplaintTransition({
      currentStatus: complaint.status,
      nextStatus: status,
      role: 'ADMIN',
      hasResolutionSubmission: Boolean(complaint.resolutionSubmittedAt),
    })
    if (!check.allowed) {
      return next(new AppError(check.message, 400))
    }
  }

  const { updated, assignment } = await db.$transaction(async (tx) => {
    let savedAssignment = null
    if (officerId) {
      savedAssignment = await tx.complaintAssignment.upsert({
        where: { complaintId: id },
        update: {
          officerId,
          assignedBy: req.user.id,
          notes: remarks || internalRemarks || null,
          assignedAt: new Date(),
          ...(officerId !== complaint.assignedOfficerId ? { acceptedAt: null } : {}),
        },
        create: { complaintId: id, officerId, assignedBy: req.user.id, notes: remarks || internalRemarks || null },
      })
    }

    const record = await tx.complaint.update({
      where: { id },
      data: {
        ...(resolvedDeptId && { departmentId: resolvedDeptId }),
        ...(officerId && {
          assignedOfficerId: officerId,
          ...(officerId !== complaint.assignedOfficerId ? { acceptedAt: null } : {}),
        }),
        ...(priority && { priority }),
        status: nextStatus,
        ...(remarks !== undefined && { remarks }),
        ...(internalRemarks !== undefined && { internalRemarks }),
        ...(nextStatus === 'RESOLVED' && !complaint.verifiedAt && {
          verifiedAt: new Date(),
          verifiedBy: req.user.id,
          resolvedAt: complaint.resolvedAt || new Date(),
        }),
      },
      include: { department: true, assignedOfficer: { select: { id: true, name: true } } },
    })

    await tx.complaintStatusHistory.create({
      data: {
        complaintId: id,
        status: nextStatus,
        changedBy: req.user.id,
        remarks: remarks || (officerId ? `Assigned to ${record.assignedOfficer?.name || 'officer'}` : 'Updated by admin'),
      },
    })

    return { updated: record, assignment: savedAssignment }
  })

  if (officerId && officerId !== complaint.assignedOfficerId) {
    await createNotification({
      userId: officerId,
      type: 'COMPLAINT_ASSIGNED',
      title: 'New Complaint Assigned',
      message: `Complaint ${complaint.complaintNumber} has been assigned to you.`,
      relatedId: id,
      relatedType: 'Complaint',
    })
  }

  await createNotification({
    userId: complaint.citizenId,
    type: 'DEPARTMENT_ASSIGNED',
    title: 'Complaint Updated by Municipality',
    message: `Your complaint ${complaint.complaintNumber} is now ${nextStatus.replace('_', ' ')}${updated.department ? ` (${updated.department.name})` : ''}.`,
    relatedId: id,
    relatedType: 'Complaint',
  })

  await logAudit({
    userId: req.user.id,
    action: 'COMPLAINT_ASSIGN',
    entity: 'Complaint',
    entityId: id,
    details: { officerId, departmentId: resolvedDeptId, priority, status: nextStatus },
    ipAddress: req.ip,
    userAgent: req.get('User-Agent'),
  })

  res.json({ success: true, message: 'Complaint updated and assigned', data: { complaint: withPendingFlag(updated), assignment } })
}))

router.post('/complaints/:id/verify', validate(verifyComplaintSchema), asyncHandler(async (req, res, next) => {
  const { id } = req.params
  const { approved, verificationNotes } = req.body
  const complaint = await db.complaint.findUnique({ where: { id } })
  if (!complaint) return next(new AppError('Complaint not found.', 404))

  if (complaint.status === 'REJECTED') {
    return next(new AppError('Rejected complaints cannot be verified.', 400))
  }
  if (approved && !complaint.resolutionSubmittedAt) {
    return next(new AppError('Cannot approve verification before an officer submits a resolution report.', 400))
  }
  if (approved && complaint.verifiedAt) {
    return next(new AppError('This complaint resolution has already been verified.', 409))
  }

  const now = new Date()
  const updated = await db.$transaction(async (tx) => {
    const record = await tx.complaint.update({
      where: { id },
      data: approved
        ? {
            status: 'RESOLVED',
            verifiedAt: now,
            verifiedBy: req.user.id,
            resolvedAt: complaint.resolvedAt || now,
            verificationNotes: verificationNotes || 'Completion verified by municipal administrator.',
            remarks: verificationNotes || 'Resolution verified and officially closed by municipality.',
          }
        : {
            status: 'IN_PROGRESS',
            resolutionSubmittedAt: null,
            resolvedAt: null,
            verifiedAt: null,
            verifiedBy: null,
            verificationNotes: verificationNotes || 'Verification rejected; reopened by administrator for further field work.',
            remarks: verificationNotes || 'Reopened by administrator for further field work.',
          },
    })

    await tx.complaintStatusHistory.create({
      data: {
        complaintId: id,
        status: record.status,
        changedBy: req.user.id,
        remarks: record.verificationNotes,
      },
    })

    return record
  })

  await createNotification({
    userId: complaint.citizenId,
    type: approved ? 'RESOLUTION_VERIFIED' : 'COMPLAINT_REOPENED',
    title: approved ? 'Resolution Verified' : 'Complaint Reopened',
    message: approved
      ? `Complaint ${complaint.complaintNumber} resolution has been verified by the municipality. You may now submit feedback.`
      : `Complaint ${complaint.complaintNumber} has been reopened for additional field work.`,
    relatedId: id,
    relatedType: 'Complaint',
  })

  if (complaint.assignedOfficerId) {
    await createNotification({
      userId: complaint.assignedOfficerId,
      type: approved ? 'RESOLUTION_APPROVED' : 'RESOLUTION_REJECTED',
      title: approved ? 'Resolution Approved' : 'Resolution Returned for Rework',
      message: approved
        ? `Your resolution for ${complaint.complaintNumber} has been approved.`
        : `Verification rejected for ${complaint.complaintNumber}. Please review notes and rework.`,
      relatedId: id,
      relatedType: 'Complaint',
    })
  }

  await logAudit({
    userId: req.user.id,
    action: approved ? 'COMPLAINT_VERIFY' : 'COMPLAINT_REOPEN',
    entity: 'Complaint',
    entityId: id,
    details: { approved, verificationNotes },
    ipAddress: req.ip,
    userAgent: req.get('User-Agent'),
  })

  res.json({
    success: true,
    message: approved ? 'Resolution verified and complaint marked Resolved' : 'Verification rejected and complaint reopened',
    data: { complaint: withPendingFlag(updated) },
  })
}))

export default router
