import path from 'path'
import { AppError } from '../utils/appError.js'
import { asyncHandler } from '../utils/asyncHandler.js'
import { db } from '../config/db.js'
import { logAudit } from '../services/audit.service.js'
import { createNotification } from '../services/notification.service.js'
import { UPLOAD_DIR } from '../middleware/upload.middleware.js'
import {
  UUID_REGEX,
  generateComplaintNumber,
  isClosedStatus,
  removeFileSafe,
  resolveSafeUploadPath,
  validateComplaintTransition,
} from '../utils/security.js'

const CATEGORY_DEPARTMENT_MAP = {
  'Road Maintenance': 'Road Maintenance Department',
  Sanitation: 'Sanitation Department',
  'Water Supply': 'Water Supply Department',
  Electrical: 'Electrical Department',
  Drainage: 'Drainage Department',
  'Public Infrastructure': 'Public Infrastructure Department',
  'Traffic and Road Safety': 'Traffic and Road Safety Department',
  'Public Health': 'Public Health Department',
}

function attachWorkflowFlags(complaint) {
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

export const createComplaint = asyncHandler(async (req, res, next) => {
  if (req.user.role !== 'CITIZEN') {
    return next(new AppError('Only citizen accounts can submit civic complaints.', 403))
  }

  const {
    title,
    category,
    description,
    address,
    lat,
    lng,
    accuracy,
    locationMethod,
    department,
    aiSuggestion,
    aiCategory,
    aiDepartment,
    aiConfidence,
  } = req.body

  const imageUrl = req.file ? `/uploads/${req.file.filename}` : null
  const imageSource = req.file
    ? (['CAMERA_CAPTURE', 'FILE_UPLOAD'].includes(req.body.imageSource) ? req.body.imageSource : 'FILE_UPLOAD')
    : null

  const requestedDeptName = department || CATEGORY_DEPARTMENT_MAP[category] || null
  let dept = null
  if (requestedDeptName) {
    dept = await db.department.findFirst({ where: { name: requestedDeptName, isActive: true } })
  }

  // Generate unique complaint number with collision retry and transactional creation
  let complaint = null
  for (let attempt = 0; attempt < 5; attempt++) {
    const complaintNumber = generateComplaintNumber()
    try {
      complaint = await db.$transaction(async (tx) => {
        // Citizens can never set official status, priority, assignment, or verification fields.
        const created = await tx.complaint.create({
          data: {
            complaintNumber,
            citizenId: req.user.id,
            title,
            category,
            description,
            address,
            lat: Number(lat),
            lng: Number(lng),
            accuracy: accuracy !== undefined && accuracy !== null && accuracy !== '' ? Number(accuracy) : null,
            locationMethod: locationMethod || (accuracy ? 'GPS' : 'Manual'),
            imageUrl,
            imageSource,
            aiSuggestion: aiSuggestion || null,
            aiCategory: aiCategory || null,
            aiDepartment: aiDepartment || null,
            aiConfidence: aiConfidence !== undefined && aiConfidence !== null && aiConfidence !== '' ? Number(aiConfidence) : null,
            departmentId: dept ? dept.id : null,
            priority: 'MEDIUM',
            status: 'PENDING',
            remarks: 'Complaint received and awaiting initial review.',
          },
          include: { department: true, citizen: { select: { id: true, name: true, email: true } } },
        })

        if (imageUrl) {
          await tx.complaintImage.create({
            data: { complaintId: created.id, url: imageUrl, type: 'ORIGINAL', uploadedBy: req.user.id },
          })
        }

        await tx.complaintStatusHistory.create({
          data: {
            complaintId: created.id,
            status: 'PENDING',
            changedBy: req.user.id,
            remarks: 'Complaint submitted by citizen.',
          },
        })

        return created
      })
      break
    } catch (err) {
      if (err.code === 'P2002' && attempt < 4) continue
      throw err
    }
  }

  const userSettings = await db.userSettings.findUnique({ where: { userId: req.user.id } })
  if (!userSettings || (userSettings.inAppNotifications && userSettings.complaintSubmissionNotifications)) {
    await createNotification({
      userId: req.user.id,
      type: 'COMPLAINT_SUBMITTED',
      title: 'Complaint Submitted',
      message: `Your complaint ${complaint.complaintNumber} ("${complaint.title}") has been registered.`,
      relatedId: complaint.id,
      relatedType: 'Complaint',
    })
  }

  const admins = await db.user.findMany({ where: { role: 'ADMIN', isActive: true }, select: { id: true } })
  for (const admin of admins) {
    await createNotification({
      userId: admin.id,
      type: 'NEW_COMPLAINT',
      title: 'New Citizen Complaint',
      message: `${complaint.complaintNumber}: ${complaint.title} (${complaint.category})`,
      relatedId: complaint.id,
      relatedType: 'Complaint',
    })
  }

  await logAudit({
    userId: req.user.id,
    action: 'COMPLAINT_CREATE',
    entity: 'Complaint',
    entityId: complaint.id,
    details: { title, category, complaintNumber: complaint.complaintNumber, departmentId: complaint.departmentId },
    ipAddress: req.ip,
    userAgent: req.get('User-Agent'),
  })

  res.status(201).json({
    success: true,
    message: 'Complaint submitted successfully',
    data: { complaint: attachWorkflowFlags(complaint) },
  })
})

export const getMyComplaints = asyncHandler(async (req, res) => {
  const { query, status, category, department, sort = 'createdAt_desc', page = 1, limit = 20, startDate, endDate } = req.query
  const where = { citizenId: req.user.id }
  if (status && status !== 'ALL') where.status = status
  if (category && category !== 'ALL') where.category = category
  if (department && department !== 'ALL') where.department = { name: department }
  if (query) {
    where.OR = [
      { complaintNumber: { contains: String(query), mode: 'insensitive' } },
      { title: { contains: String(query), mode: 'insensitive' } },
      { address: { contains: String(query), mode: 'insensitive' } },
    ]
  }
  if (startDate || endDate) {
    where.createdAt = {}
    if (startDate) where.createdAt.gte = new Date(startDate)
    if (endDate) {
      const end = new Date(endDate)
      end.setHours(23, 59, 59, 999)
      where.createdAt.lte = end
    }
  }

  let orderBy = { createdAt: 'desc' }
  if (sort === 'createdAt_asc') orderBy = { createdAt: 'asc' }
  else if (sort === 'priority_desc') orderBy = { priority: 'desc' }
  else if (sort === 'status_asc') orderBy = { status: 'asc' }

  const pageNum = Math.max(1, parseInt(page, 10) || 1)
  const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20))

  const [complaints, total] = await Promise.all([
    db.complaint.findMany({
      where,
      include: {
        department: { select: { id: true, name: true, contactEmail: true, contactPhone: true } },
        assignedOfficer: { select: { id: true, name: true } },
        feedback: true,
      },
      orderBy,
      skip: (pageNum - 1) * limitNum,
      take: limitNum,
    }),
    db.complaint.count({ where }),
  ])

  const sanitized = complaints.map(({ internalRemarks: _ir, ...rest }) => attachWorkflowFlags(rest))

  res.json({
    success: true,
    data: {
      complaints: sanitized,
      pagination: { page: pageNum, limit: limitNum, total, pages: Math.max(1, Math.ceil(total / limitNum)) },
    },
  })
})

export const getComplaintById = asyncHandler(async (req, res, next) => {
  const { id } = req.params
  const where = UUID_REGEX.test(id) ? { id } : { complaintNumber: String(id).toUpperCase() }

  const complaint = await db.complaint.findUnique({
    where,
    include: {
      department: true,
      assignedOfficer: {
        select: {
          id: true,
          name: true,
          email: req.user.role === 'ADMIN',
          phone: req.user.role === 'ADMIN',
          officerProfile: {
            select: { employeeId: true, designation: true, area: true, availabilityStatus: true },
          },
        },
      },
      assignment: true,
      images: { orderBy: { createdAt: 'asc' } },
      statusHistory: {
        orderBy: { createdAt: 'desc' },
        include: { changer: { select: { id: true, name: true, role: true } } },
      },
      resolutionReportDetail: true,
      feedback: true,
      citizen: {
        select: {
          id: true,
          name: true,
          email: req.user.role === 'ADMIN',
          phone: req.user.role === 'ADMIN',
        },
      },
    },
  })

  if (!complaint) {
    return next(new AppError('Complaint not found.', 404))
  }
  if (req.user.role === 'CITIZEN' && complaint.citizenId !== req.user.id) {
    return next(new AppError('You can only view your own complaints.', 403))
  }
  if (req.user.role === 'OFFICER') {
    const officer = await db.officerProfile.findUnique({ where: { userId: req.user.id } })
    if (!officer || !officer.isActive || complaint.assignedOfficerId !== req.user.id) {
      return next(new AppError('You are not authorized to view this complaint.', 403))
    }
  }

  const output = req.user.role === 'CITIZEN'
    ? attachWorkflowFlags((({ internalRemarks: _ir, ...rest }) => rest)(complaint))
    : attachWorkflowFlags(complaint)

  res.json({ success: true, data: { complaint: output } })
})

export const updateComplaint = asyncHandler(async (req, res, next) => {
  const { id } = req.params
  const { status, department, departmentId, assignedOfficerId, priority, remarks, internalRemarks } = req.body

  const complaint = await db.complaint.findUnique({ where: { id } })
  if (!complaint) {
    return next(new AppError('Complaint not found.', 404))
  }
  if (req.user.role === 'CITIZEN') {
    return next(new AppError('Citizens cannot update complaint status or assignments.', 403))
  }
  if (isClosedStatus(complaint.status)) {
    return next(new AppError(`Complaint is already ${complaint.status.toLowerCase()} and cannot be modified.`, 400))
  }
  if (req.user.role === 'OFFICER') {
    if (complaint.assignedOfficerId !== req.user.id) {
      return next(new AppError('You can only update complaints assigned to you.', 403))
    }
    if (department || departmentId || assignedOfficerId !== undefined || priority !== undefined) {
      return next(new AppError('Officers cannot change department, priority, or assignment.', 403))
    }
  }

  if (status) {
    const check = validateComplaintTransition({
      currentStatus: complaint.status,
      nextStatus: status,
      role: req.user.role,
      hasResolutionSubmission: Boolean(complaint.resolutionSubmittedAt),
    })
    if (!check.allowed) {
      return next(new AppError(check.message, 400))
    }
  }

  const updateData = {}
  if (status) updateData.status = status
  if (req.user.role === 'ADMIN') {
    if (departmentId) {
      const deptRecord = await db.department.findUnique({ where: { id: departmentId } })
      if (!deptRecord) return next(new AppError('Department not found.', 404))
      updateData.department = { connect: { id: deptRecord.id } }
    } else if (department && department !== 'Awaiting assignment') {
      const deptRecord = await db.department.findFirst({ where: { name: department } })
      if (deptRecord) updateData.department = { connect: { id: deptRecord.id } }
    }
    if (assignedOfficerId !== undefined) {
      if (assignedOfficerId) {
        const officerProfile = await db.officerProfile.findUnique({ where: { userId: assignedOfficerId } })
        if (!officerProfile || !officerProfile.isActive) {
          return next(new AppError('Selected officer is not active or does not exist.', 400))
        }
        updateData.assignedOfficer = { connect: { id: assignedOfficerId } }
      } else {
        updateData.assignedOfficer = { disconnect: true }
      }
    }
    if (priority) updateData.priority = priority
    if (internalRemarks !== undefined) updateData.internalRemarks = internalRemarks
  }

  if (remarks !== undefined) updateData.remarks = remarks
  if (req.user.role === 'ADMIN' && status === 'RESOLVED' && !complaint.verifiedAt) {
    updateData.verifiedAt = new Date()
    updateData.verifiedBy = req.user.id
    updateData.resolvedAt = complaint.resolvedAt || new Date()
  }

  const updated = await db.$transaction(async (tx) => {
    const record = await tx.complaint.update({
      where: { id },
      data: updateData,
      include: {
        department: true,
        assignedOfficer: { select: { id: true, name: true, officerProfile: { select: { employeeId: true, designation: true } } } },
      },
    })

    if (req.user.role === 'ADMIN' && assignedOfficerId && assignedOfficerId !== complaint.assignedOfficerId) {
      await tx.complaintAssignment.upsert({
        where: { complaintId: id },
        update: { officerId: assignedOfficerId, assignedBy: req.user.id, notes: remarks || internalRemarks || null, assignedAt: new Date(), acceptedAt: null },
        create: { complaintId: id, officerId: assignedOfficerId, assignedBy: req.user.id, notes: remarks || internalRemarks || null },
      })
    }

    if (status || remarks) {
      await tx.complaintStatusHistory.create({
        data: {
          complaintId: id,
          status: status || record.status,
          changedBy: req.user.id,
          remarks: remarks || `Status updated to ${status || record.status}`,
        },
      })
    }

    return record
  })

  if (req.user.role === 'ADMIN' && assignedOfficerId && assignedOfficerId !== complaint.assignedOfficerId) {
    await createNotification({
      userId: assignedOfficerId,
      type: 'COMPLAINT_ASSIGNED',
      title: 'New Complaint Assigned',
      message: `Complaint ${complaint.complaintNumber} has been assigned to you.`,
      relatedId: id,
      relatedType: 'Complaint',
    })
  }

  const citizenSettings = await db.userSettings.findUnique({ where: { userId: complaint.citizenId } })
  const allowInApp = !citizenSettings || citizenSettings.inAppNotifications
  if (allowInApp && status && status !== complaint.status) {
    const typeMap = {
      IN_PROGRESS: ['COMPLAINT_IN_PROGRESS', 'Complaint In Progress', citizenSettings?.inProgressNotifications !== false],
      RESOLVED: ['COMPLAINT_RESOLVED', 'Complaint Resolved', citizenSettings?.resolutionNotifications !== false],
      REJECTED: ['COMPLAINT_REJECTED', 'Complaint Status Updated', true],
    }
    const entry = typeMap[status]
    if (entry && entry[2]) {
      await createNotification({
        userId: complaint.citizenId,
        type: entry[0],
        title: entry[1],
        message: `Your complaint ${complaint.complaintNumber} ("${updated.title}") is now ${status.replace('_', ' ')}.`,
        relatedId: complaint.id,
        relatedType: 'Complaint',
      })
    }
  }

  await logAudit({
    userId: req.user.id,
    action: 'COMPLAINT_UPDATE',
    entity: 'Complaint',
    entityId: id,
    details: { status, priority, assignedOfficerId },
    ipAddress: req.ip,
    userAgent: req.get('User-Agent'),
  })

  res.json({ success: true, message: 'Complaint updated successfully', data: { complaint: attachWorkflowFlags(updated) } })
})

export const getAllComplaints = asyncHandler(async (req, res) => {
  const { query, status, category, department, priority, sort = 'createdAt_desc', page = 1, limit = 50, startDate, endDate } = req.query
  const where = {}
  if (req.user.role === 'OFFICER') {
    where.assignedOfficerId = req.user.id
  }
  if (status && status !== 'ALL') where.status = status
  if (category && category !== 'ALL') where.category = category
  if (department && department !== 'ALL') where.departmentId = department
  if (priority && priority !== 'ALL') where.priority = priority
  if (query) {
    where.OR = [
      { complaintNumber: { contains: String(query), mode: 'insensitive' } },
      { title: { contains: String(query), mode: 'insensitive' } },
      { address: { contains: String(query), mode: 'insensitive' } },
    ]
  }
  if (startDate || endDate) {
    where.createdAt = {}
    if (startDate) where.createdAt.gte = new Date(startDate)
    if (endDate) where.createdAt.lte = new Date(endDate)
  }

  const orderBy = sort === 'createdAt_asc' ? { createdAt: 'asc' } : { createdAt: 'desc' }
  const pageNum = Math.max(1, parseInt(page, 10) || 1)
  const limitNum = Math.min(200, Math.max(1, parseInt(limit, 10) || 50))

  const [complaints, total] = await Promise.all([
    db.complaint.findMany({
      where,
      include: {
        department: { select: { id: true, name: true } },
        assignedOfficer: { select: { id: true, name: true } },
        citizen: { select: { id: true, name: true, email: req.user.role === 'ADMIN' } },
        feedback: true,
      },
      orderBy,
      skip: (pageNum - 1) * limitNum,
      take: limitNum,
    }),
    db.complaint.count({ where }),
  ])

  res.json({
    success: true,
    data: {
      complaints: complaints.map(attachWorkflowFlags),
      pagination: { page: pageNum, limit: limitNum, total, pages: Math.max(1, Math.ceil(total / limitNum)) },
    },
  })
})

export const cancelComplaint = asyncHandler(async (req, res, next) => {
  const { id } = req.params
  const where = UUID_REGEX.test(id) ? { id } : { complaintNumber: String(id).toUpperCase() }
  const complaint = await db.complaint.findUnique({ where })
  if (!complaint) {
    return next(new AppError('Complaint not found.', 404))
  }
  if (req.user.role === 'CITIZEN' && complaint.citizenId !== req.user.id) {
    return next(new AppError('You can only cancel your own complaints.', 403))
  }
  if (req.user.role === 'OFFICER') {
    return next(new AppError('Officers cannot cancel citizen complaints.', 403))
  }
  if (complaint.status !== 'PENDING' || complaint.assignedOfficerId) {
    return next(new AppError('Only unassigned pending complaints can be cancelled.', 400))
  }

  const updated = await db.$transaction(async (tx) => {
    const record = await tx.complaint.update({
      where: { id: complaint.id },
      data: {
        status: 'REJECTED',
        remarks: 'Withdrawn/cancelled by citizen prior to assignment.',
      },
    })
    await tx.complaintStatusHistory.create({
      data: {
        complaintId: complaint.id,
        status: 'REJECTED',
        changedBy: req.user.id,
        remarks: 'Complaint withdrawn by citizen.',
      },
    })
    return record
  })

  await logAudit({
    userId: req.user.id,
    action: 'COMPLAINT_CANCEL',
    entity: 'Complaint',
    entityId: complaint.id,
    ipAddress: req.ip,
    userAgent: req.get('User-Agent'),
  })

  res.json({ success: true, message: 'Complaint cancelled successfully', data: { complaint: attachWorkflowFlags(updated) } })
})

export const deleteComplaint = asyncHandler(async (req, res, next) => {
  const { id } = req.params
  if (!UUID_REGEX.test(id)) {
    return next(new AppError('Invalid complaint identifier.', 400))
  }
  const complaint = await db.complaint.findUnique({
    where: { id },
    include: { images: true, resolutionReportDetail: true },
  })
  if (!complaint) {
    return next(new AppError('Complaint not found.', 404))
  }
  if (req.user.role === 'CITIZEN') {
    if (complaint.citizenId !== req.user.id) {
      return next(new AppError('You can only delete your own complaints.', 403))
    }
    if (complaint.status !== 'PENDING' || complaint.assignedOfficerId) {
      return next(new AppError('Only unassigned pending complaints can be deleted.', 400))
    }
  }
  if (req.user.role === 'OFFICER') {
    return next(new AppError('Officers cannot delete complaints or citizen evidence.', 403))
  }

  await db.complaint.delete({ where: { id } })

  // Remove associated uploaded files safely after DB record deletion
  const urls = new Set([
    complaint.imageUrl,
    complaint.resolutionImage,
    complaint.resolutionReportDetail?.beforeImageUrl,
    complaint.resolutionReportDetail?.afterImageUrl,
    ...(complaint.images || []).map((img) => img.url),
  ])
  for (const url of urls) {
    if (url && url.startsWith('/uploads/')) {
      const safePath = resolveSafeUploadPath(UPLOAD_DIR, path.basename(url))
      removeFileSafe(safePath)
    }
  }

  await logAudit({
    userId: req.user.id,
    action: 'COMPLAINT_DELETE',
    entity: 'Complaint',
    entityId: id,
    details: { complaintNumber: complaint.complaintNumber },
    ipAddress: req.ip,
    userAgent: req.get('User-Agent'),
  })
  res.json({ success: true, message: 'Complaint deleted successfully' })
})
