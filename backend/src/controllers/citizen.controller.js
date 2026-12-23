import { asyncHandler } from '../utils/asyncHandler.js'
import { db } from '../config/db.js'

export const getDashboardStats = asyncHandler(async (req, res) => {
  const [complaints, notifications] = await Promise.all([
    db.complaint.findMany({
      where: { citizenId: req.user.id },
      include: {
        department: { select: { id: true, name: true } },
        assignedOfficer: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
    }),
    db.notification.findMany({
      where: { userId: req.user.id },
      orderBy: { createdAt: 'desc' },
      take: 6,
    }),
  ])

  const stats = {
    total: complaints.length,
    pending: complaints.filter((c) => c.status === 'PENDING').length,
    assigned: complaints.filter((c) => Boolean(c.assignedOfficerId) && c.status !== 'RESOLVED' && c.status !== 'REJECTED').length,
    inProgress: complaints.filter((c) => c.status === 'IN_PROGRESS').length,
    resolved: complaints.filter((c) => c.status === 'RESOLVED').length,
    rejected: complaints.filter((c) => c.status === 'REJECTED').length,
  }

  const byCategoryMap = complaints.reduce((acc, c) => {
    acc[c.category] = (acc[c.category] || 0) + 1
    return acc
  }, {})

  const byStatusMap = {
    Pending: stats.pending,
    'In Progress': stats.inProgress,
    Resolved: stats.resolved,
    Rejected: stats.rejected,
  }

  const monthlyMap = complaints.reduce((acc, c) => {
    const key = c.createdAt.toISOString().slice(0, 7)
    acc[key] = (acc[key] || 0) + 1
    return acc
  }, {})

  res.json({
    success: true,
    data: {
      stats,
      byCategory: Object.entries(byCategoryMap).map(([name, value]) => ({ name, value })),
      byStatus: Object.entries(byStatusMap).map(([name, value]) => ({ name, value })),
      monthlyTrend: Object.entries(monthlyMap)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([name, value]) => ({ name, value })),
      recentComplaints: complaints.slice(0, 5),
      latestNotifications: notifications,
    },
  })
})

export const getProfile = asyncHandler(async (req, res) => {
  const user = await db.user.findUnique({
    where: { id: req.user.id },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      avatar: true,
      role: true,
      createdAt: true,
      lastLoginAt: true,
      citizenProfile: true,
      settings: true,
    },
  })
  res.json({ success: true, data: { user } })
})

export const getComplaintStatsChart = asyncHandler(async (req, res) => {
  const complaints = await db.complaint.findMany({ where: { citizenId: req.user.id } })
  const byStatus = complaints.reduce((acc, c) => {
    acc[c.status] = (acc[c.status] || 0) + 1
    return acc
  }, {})
  const byCategory = complaints.reduce((acc, c) => {
    acc[c.category] = (acc[c.category] || 0) + 1
    return acc
  }, {})
  res.json({ success: true, data: { byStatus, byCategory } })
})

export const getDepartmentsForCitizen = asyncHandler(async (req, res) => {
  const departments = await db.department.findMany({
    where: { isActive: true },
    select: { id: true, name: true, description: true, head: true, contactEmail: true, contactPhone: true, address: true },
    orderBy: { name: 'asc' },
  })
  res.json({ success: true, data: { departments } })
})
