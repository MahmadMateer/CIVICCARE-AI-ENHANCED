import { AppError } from '../utils/appError.js'
import { asyncHandler } from '../utils/asyncHandler.js'
import { db } from '../config/db.js'
import { logAudit } from '../services/audit.service.js'
import { createNotification } from '../services/notification.service.js'
import { isValidUuid } from '../utils/security.js'

export const submitFeedback = asyncHandler(async (req, res, next) => {
  const { complaintId, rating, feedback, isSatisfied } = req.body
  const citizenId = req.user.id

  if (req.user.role !== 'CITIZEN') {
    return next(new AppError('Only citizens can submit resolution feedback.', 403))
  }

  const complaint = await db.complaint.findUnique({ where: { id: complaintId } })
  if (!complaint) {
    return next(new AppError('Complaint not found.', 404))
  }
  if (complaint.citizenId !== citizenId) {
    return next(new AppError('You can only give feedback on your own complaints.', 403))
  }
  if (complaint.status !== 'RESOLVED' || !complaint.verifiedAt) {
    return next(new AppError('Feedback can only be submitted after the complaint resolution has been verified by the municipality.', 400))
  }

  const existing = await db.citizenFeedback.findUnique({ where: { complaintId } })
  if (existing) {
    return next(new AppError('Feedback already submitted for this complaint.', 409))
  }

  const fb = await db.citizenFeedback.create({
    data: {
      complaintId,
      citizenId,
      rating: parseInt(rating, 10),
      feedback: feedback || null,
      isSatisfied: isSatisfied !== false,
    },
  })

  if (isSatisfied === false) {
    const admins = await db.user.findMany({ where: { role: 'ADMIN', isActive: true }, select: { id: true } })
    for (const admin of admins) {
      await createNotification({
        userId: admin.id,
        type: 'UNSATISFACTORY_FEEDBACK',
        title: 'Unsatisfactory Resolution Reported',
        message: `Citizen reported unsatisfactory resolution for ${complaint.complaintNumber} (${rating}/5).`,
        relatedId: complaint.id,
        relatedType: 'Complaint',
      })
    }
  }

  await logAudit({
    userId: citizenId,
    action: 'FEEDBACK_SUBMIT',
    entity: 'CitizenFeedback',
    entityId: fb.id,
    details: { rating, complaintId, isSatisfied: fb.isSatisfied },
    ipAddress: req.ip,
    userAgent: req.get('User-Agent'),
  })

  res.status(201).json({ success: true, message: 'Feedback submitted successfully', data: { feedback: fb } })
})

export const getComplaintFeedback = asyncHandler(async (req, res, next) => {
  const { complaintId } = req.params
  if (!isValidUuid(complaintId)) {
    return next(new AppError('Invalid complaint identifier.', 400))
  }
  const complaint = await db.complaint.findUnique({ where: { id: complaintId } })
  if (!complaint) return next(new AppError('Complaint not found.', 404))
  if (req.user.role === 'CITIZEN' && complaint.citizenId !== req.user.id) {
    return next(new AppError('Not authorized.', 403))
  }
  if (req.user.role === 'OFFICER' && complaint.assignedOfficerId !== req.user.id) {
    return next(new AppError('Not authorized to view feedback for this complaint.', 403))
  }
  const fb = await db.citizenFeedback.findUnique({ where: { complaintId } })
  res.json({ success: true, data: { feedback: fb } })
})

export const getAllFeedback = asyncHandler(async (req, res) => {
  const { page = 1, limit = 50 } = req.query
  const pageNum = Math.max(1, parseInt(page, 10) || 1)
  const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 50))
  const [feedback, total] = await Promise.all([
    db.citizenFeedback.findMany({
      include: {
        citizen: { select: { id: true, name: true, email: true } },
        complaint: { select: { id: true, title: true, complaintNumber: true, department: { select: { name: true } } } },
      },
      orderBy: { createdAt: 'desc' },
      skip: (pageNum - 1) * limitNum,
      take: limitNum,
    }),
    db.citizenFeedback.count(),
  ])
  res.json({
    success: true,
    data: { feedback, pagination: { page: pageNum, limit: limitNum, total } },
  })
})
