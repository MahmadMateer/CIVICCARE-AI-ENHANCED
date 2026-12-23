import { Router } from 'express'
import { authenticate, authorize } from '../middleware/auth.middleware.js'
import { validate } from '../middleware/validate.middleware.js'
import { assignmentCreateSchema } from '../validators/index.js'
import { db } from '../config/db.js'
import { asyncHandler } from '../utils/asyncHandler.js'
import { AppError } from '../utils/appError.js'
import { isClosedStatus } from '../utils/security.js'
import { logAudit } from '../services/audit.service.js'
import { createNotification } from '../services/notification.service.js'

const router = Router()

router.get('/', authenticate, authorize('ADMIN', 'OFFICER'), asyncHandler(async (req, res) => {
  const where = {}
  if (req.user.role === 'OFFICER') where.officerId = req.user.id
  const assignments = await db.complaintAssignment.findMany({
    where,
    include: {
      complaint: { include: { citizen: { select: { id: true, name: true } }, department: true } },
      officer: {
        select: {
          id: true,
          name: true,
          officerProfile: { select: { employeeId: true, designation: true } },
        },
      },
      assigner: { select: { id: true, name: true } },
    },
    orderBy: { assignedAt: 'desc' },
  })
  res.json({ success: true, data: { assignments } })
}))

router.post('/', authenticate, authorize('ADMIN'), validate(assignmentCreateSchema), asyncHandler(async (req, res, next) => {
  const { complaintId, officerId, notes } = req.body
  const complaint = await db.complaint.findUnique({ where: { id: complaintId } })
  if (!complaint) {
    return next(new AppError('Complaint not found.', 404))
  }
  if (isClosedStatus(complaint.status)) {
    return next(new AppError(`Cannot assign or reassign a ${complaint.status.toLowerCase()} complaint.`, 400))
  }

  const officerUser = await db.user.findUnique({
    where: { id: officerId },
    include: { officerProfile: true },
  })
  if (!officerUser || officerUser.role !== 'OFFICER' || !officerUser.isActive) {
    return next(new AppError('Selected user is not an active officer.', 400))
  }

  const nextStatus = complaint.status === 'PENDING' ? 'IN_PROGRESS' : complaint.status

  const assignment = await db.$transaction(async (tx) => {
    const saved = await tx.complaintAssignment.upsert({
      where: { complaintId },
      update: {
        officerId,
        assignedBy: req.user.id,
        notes: notes || null,
        assignedAt: new Date(),
        acceptedAt: null,
        status: 'ASSIGNED',
      },
      create: {
        complaintId,
        officerId,
        assignedBy: req.user.id,
        notes: notes || null,
      },
      include: {
        complaint: true,
        officer: {
          select: { id: true, name: true, officerProfile: { select: { employeeId: true } } },
        },
      },
    })

    await tx.complaint.update({
      where: { id: complaintId },
      data: {
        assignedOfficerId: officerId,
        departmentId: officerUser.officerProfile?.departmentId || complaint.departmentId,
        status: nextStatus,
      },
    })

    await tx.complaintStatusHistory.create({
      data: {
        complaintId,
        status: nextStatus,
        changedBy: req.user.id,
        remarks: notes || `Assigned to officer ${officerUser.name}.`,
      },
    })

    return saved
  })

  await createNotification({
    userId: officerId,
    type: 'COMPLAINT_ASSIGNED',
    title: 'New Complaint Assigned',
    message: `You have been assigned to complaint ${complaint.complaintNumber}.`,
    relatedId: complaintId,
    relatedType: 'Complaint',
  })

  await logAudit({
    userId: req.user.id,
    action: 'ASSIGNMENT_CREATE',
    entity: 'ComplaintAssignment',
    entityId: assignment.id,
    details: { complaintId, officerId },
    ipAddress: req.ip,
    userAgent: req.get('User-Agent'),
  })

  res.status(201).json({ success: true, message: 'Complaint assigned', data: { assignment } })
}))

export default router
