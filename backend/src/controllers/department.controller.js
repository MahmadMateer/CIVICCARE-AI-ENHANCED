import { AppError } from '../utils/appError.js'
import { asyncHandler } from '../utils/asyncHandler.js'
import { db } from '../config/db.js'
import { logAudit } from '../services/audit.service.js'
import { isValidUuid } from '../utils/security.js'

export const listDepartments = asyncHandler(async (req, res) => {
  const isAdmin = req.user.role === 'ADMIN'
  const departments = await db.department.findMany({
    include: isAdmin
      ? {
          officers: {
            include: {
              user: { select: { id: true, name: true, email: true, phone: true, isActive: true } },
            },
          },
          complaints: {
            select: { id: true, status: true },
          },
        }
      : {
          complaints: {
            select: { id: true, status: true },
          },
        },
    orderBy: { name: 'asc' },
  })

  const enriched = departments.map((d) => {
    const counts = {
      total: d.complaints.length,
      pending: d.complaints.filter((c) => c.status === 'PENDING').length,
      inProgress: d.complaints.filter((c) => c.status === 'IN_PROGRESS').length,
      resolved: d.complaints.filter((c) => c.status === 'RESOLVED').length,
    }
    const { complaints: _c, ...rest } = d
    return { ...rest, counts }
  })

  res.json({ success: true, data: { departments: enriched } })
})

export const getDepartment = asyncHandler(async (req, res, next) => {
  const { id } = req.params
  if (!isValidUuid(id)) {
    return next(new AppError('Invalid department identifier.', 400))
  }
  const isAdmin = req.user.role === 'ADMIN'

  const dept = await db.department.findUnique({
    where: { id },
    include: isAdmin
      ? {
          officers: {
            include: {
              user: { select: { id: true, name: true, email: true, phone: true, isActive: true } },
            },
          },
          complaints: {
            include: {
              citizen: { select: { id: true, name: true } },
              assignedOfficer: { select: { id: true, name: true } },
            },
            orderBy: { createdAt: 'desc' },
          },
        }
      : undefined,
  })
  if (!dept) {
    return next(new AppError('Department not found.', 404))
  }
  res.json({ success: true, data: { department: dept } })
})

export const createDepartment = asyncHandler(async (req, res) => {
  const { name, description, head, contactEmail, contactPhone, address, isActive } = req.body
  const dept = await db.department.create({
    data: {
      name,
      description,
      head,
      contactEmail: contactEmail || null,
      contactPhone: contactPhone || null,
      address: address || null,
      isActive: isActive !== false,
    },
  })
  await logAudit({
    userId: req.user.id,
    action: 'DEPARTMENT_CREATE',
    entity: 'Department',
    entityId: dept.id,
    details: { name },
    ipAddress: req.ip,
    userAgent: req.get('User-Agent'),
  })
  res.status(201).json({ success: true, message: 'Department created', data: { department: dept } })
})

export const updateDepartment = asyncHandler(async (req, res) => {
  const { id } = req.params
  const { name, description, head, contactEmail, contactPhone, address, isActive } = req.body
  const dept = await db.department.update({
    where: { id },
    data: {
      ...(name !== undefined && { name }),
      ...(description !== undefined && { description }),
      ...(head !== undefined && { head }),
      ...(contactEmail !== undefined && { contactEmail: contactEmail || null }),
      ...(contactPhone !== undefined && { contactPhone: contactPhone || null }),
      ...(address !== undefined && { address: address || null }),
      ...(isActive !== undefined && { isActive }),
    },
  })
  await logAudit({
    userId: req.user.id,
    action: 'DEPARTMENT_UPDATE',
    entity: 'Department',
    entityId: id,
    ipAddress: req.ip,
    userAgent: req.get('User-Agent'),
  })
  res.json({ success: true, message: 'Department updated', data: { department: dept } })
})

export const deleteDepartment = asyncHandler(async (req, res, next) => {
  const { id } = req.params
  if (!isValidUuid(id)) {
    return next(new AppError('Invalid department identifier.', 400))
  }
  const complaintCount = await db.complaint.count({ where: { departmentId: id } })
  if (complaintCount > 0) {
    return next(new AppError('Cannot delete department with linked complaints. Deactivate instead.', 400))
  }
  const officerCount = await db.officerProfile.count({ where: { departmentId: id } })
  if (officerCount > 0) {
    return next(new AppError('Cannot delete department with assigned officers. Reassign or deactivate instead.', 400))
  }
  await db.department.delete({ where: { id } })
  await logAudit({
    userId: req.user.id,
    action: 'DEPARTMENT_DELETE',
    entity: 'Department',
    entityId: id,
    ipAddress: req.ip,
    userAgent: req.get('User-Agent'),
  })
  res.json({ success: true, message: 'Department deleted' })
})

export const assignDepartmentHead = asyncHandler(async (req, res) => {
  const { id } = req.params
  const { head } = req.body
  const dept = await db.department.update({ where: { id }, data: { head } })
  await logAudit({
    userId: req.user.id,
    action: 'DEPARTMENT_HEAD_ASSIGN',
    entity: 'Department',
    entityId: id,
    details: { head },
    ipAddress: req.ip,
    userAgent: req.get('User-Agent'),
  })
  res.json({ success: true, message: 'Department head assigned', data: { department: dept } })
})
