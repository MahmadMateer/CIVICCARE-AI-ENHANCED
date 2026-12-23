import { AppError } from '../utils/appError.js'
import { asyncHandler } from '../utils/asyncHandler.js'
import { db, isDatabaseConfigured } from '../config/db.js'
import { getAiConfig } from '../services/ai.service.js'
import { logAudit } from '../services/audit.service.js'
import { getRecentApiErrors, getUploadsStorageStats } from '../services/monitoring.service.js'
import { validateSafeExternalUrl } from '../utils/security.js'

const PUBLIC_KEYS = [
  'platform_name',
  'platform_logo',
  'contact_email',
  'contact_phone',
  'platform_address',
  'default_city',
  'timezone',
  'date_format',
  'ai_enabled',
]

const ALLOWED_SETTING_KEYS = new Set([
  ...PUBLIC_KEYS,
  'ai_provider',
  'ai_model',
  'ai_system_prompt',
  'ai_max_tokens',
  'ai_temperature',
  'ai_rate_limit',
  'openai_api_key',
  'openai_base_url',
  'smtp_host',
  'smtp_port',
  'smtp_user',
  'smtp_pass',
  'smtp_from',
  'sms_provider',
  'sms_api_key',
  'sms_from',
  'maintenance_mode',
])

const SECRET_KEYS = new Set(['openai_api_key', 'smtp_pass', 'sms_api_key'])

function validateSettingEntry(key, value) {
  if (!ALLOWED_SETTING_KEYS.has(key)) {
    throw new AppError(`Setting key "${key}" is not permitted.`, 400)
  }
  if (key === 'openai_base_url' && value) {
    const check = validateSafeExternalUrl(String(value).trim())
    if (!check.ok) {
      throw new AppError(`Invalid openai_base_url: ${check.reason}`, 400)
    }
  }
}

export const getPublicConfig = asyncHandler(async (req, res) => {
  const rows = isDatabaseConfigured()
    ? await db.systemSettings.findMany({
        where: { key: { in: PUBLIC_KEYS }, isSecret: false },
      }).catch(() => [])
    : []
  const config = Object.fromEntries(rows.map((r) => [r.key, r.value]))
  res.json({
    success: true,
    data: {
      config: {
        platform_name: config.platform_name || 'CIVICCARE',
        platform_logo: config.platform_logo || '',
        contact_email: config.contact_email || 'support@civiccare.in',
        contact_phone: config.contact_phone || '1800 202 2026',
        platform_address: config.platform_address || 'Municipal Corporation, Smart City',
        default_city: config.default_city || 'Mangaluru',
        timezone: config.timezone || 'Asia/Kolkata',
        date_format: config.date_format || 'DD/MM/YYYY',
        ai_enabled: config.ai_enabled !== 'false',
      },
    },
  })
})

export const getSystemStatus = asyncHandler(async (req, res) => {
  let dbConnected = false
  if (isDatabaseConfigured()) {
    try {
      await db.$queryRaw`SELECT 1`
      dbConnected = true
    } catch {
      dbConnected = false
    }
  }

  const aiCfg = await getAiConfig()
  const storage = getUploadsStorageStats()
  const recentErrors = getRecentApiErrors()
  const recentActivity = dbConnected
    ? await db.auditLog.findMany({
        include: { user: { select: { id: true, name: true, role: true } } },
        orderBy: { createdAt: 'desc' },
        take: 12,
      }).catch(() => [])
    : []

  res.json({
    success: true,
    data: {
      backend: 'online',
      uptimeSeconds: Math.floor(process.uptime()),
      database: dbConnected ? 'connected' : isDatabaseConfigured() ? 'disconnected' : 'not_configured',
      ai: !aiCfg.enabled ? 'disabled' : aiCfg.demo ? 'demo_mode' : 'connected',
      aiProvider: aiCfg.provider,
      aiModel: aiCfg.model,
      storage,
      apiErrorsCount: recentErrors.length,
      recentErrors: recentErrors.slice(0, 15),
      recentActivity,
      timestamp: new Date().toISOString(),
    },
  })
})

export const listSystemSettings = asyncHandler(async (req, res) => {
  const settings = await db.systemSettings.findMany({ orderBy: { key: 'asc' } })
  const sanitized = settings.map((s) => ({
    key: s.key,
    value: s.isSecret ? (s.value ? '***CONFIGURED***' : '') : s.value,
    hasValue: Boolean(s.value),
    isSecret: s.isSecret,
    description: s.description,
    updatedAt: s.updatedAt,
  }))
  res.json({ success: true, data: { settings: sanitized } })
})

export const updateSystemSetting = asyncHandler(async (req, res) => {
  const { key, value, isSecret, description } = req.body
  validateSettingEntry(key, value)

  const secretFlag = Boolean(isSecret || SECRET_KEYS.has(key))
  if (secretFlag && (!value || value === '***CONFIGURED***' || value === '***HIDDEN***')) {
    return res.json({ success: true, message: 'Existing secret preserved', data: { key, isSecret: true } })
  }

  const setting = await db.systemSettings.upsert({
    where: { key },
    update: {
      value,
      isSecret: secretFlag,
      ...(description && { description }),
      updatedBy: req.user.id,
    },
    create: {
      key,
      value,
      isSecret: secretFlag,
      description,
      updatedBy: req.user.id,
    },
  })

  await logAudit({
    userId: req.user.id,
    action: 'SYSTEM_SETTING_UPDATE',
    entity: 'SystemSettings',
    entityId: setting.id,
    details: { key, isSecret: secretFlag },
    ipAddress: req.ip,
    userAgent: req.get('User-Agent'),
  })

  res.json({ success: true, message: 'Setting updated', data: { key: setting.key, isSecret: setting.isSecret } })
})

export const updateSystemSettingsBulk = asyncHandler(async (req, res) => {
  const { settings } = req.body
  for (const item of settings) {
    validateSettingEntry(item.key, item.value)
  }

  const updatedKeys = []

  for (const item of settings) {
    const secretFlag = Boolean(item.isSecret || SECRET_KEYS.has(item.key))
    if (secretFlag && (!item.value || item.value === '***CONFIGURED***' || item.value === '***HIDDEN***')) {
      continue
    }
    await db.systemSettings.upsert({
      where: { key: item.key },
      update: {
        value: String(item.value),
        isSecret: secretFlag,
        ...(item.description && { description: item.description }),
        updatedBy: req.user.id,
      },
      create: {
        key: item.key,
        value: String(item.value),
        isSecret: secretFlag,
        description: item.description,
        updatedBy: req.user.id,
      },
    })
    updatedKeys.push(item.key)
  }

  await logAudit({
    userId: req.user.id,
    action: 'SYSTEM_SETTINGS_BULK_UPDATE',
    entity: 'SystemSettings',
    details: { keys: updatedKeys },
    ipAddress: req.ip,
    userAgent: req.get('User-Agent'),
  })

  res.json({ success: true, message: 'Configuration saved successfully', data: { updatedKeys } })
})

export const uploadPlatformLogo = asyncHandler(async (req, res, next) => {
  if (!req.file) {
    return next(new AppError('Please select a logo image file.', 400))
  }
  const logoUrl = `/uploads/${req.file.filename}`
  await db.systemSettings.upsert({
    where: { key: 'platform_logo' },
    update: { value: logoUrl, updatedBy: req.user.id },
    create: { key: 'platform_logo', value: logoUrl, isSecret: false, description: 'Platform logo URL', updatedBy: req.user.id },
  })
  await logAudit({
    userId: req.user.id,
    action: 'PLATFORM_LOGO_UPDATE',
    entity: 'SystemSettings',
    details: { logoUrl },
    ipAddress: req.ip,
    userAgent: req.get('User-Agent'),
  })
  res.json({ success: true, message: 'Platform logo uploaded', data: { logoUrl } })
})

export const getAuditLogs = asyncHandler(async (req, res) => {
  const { page = 1, limit = 50, action } = req.query
  const pageNum = Math.max(1, parseInt(page, 10) || 1)
  const limitNum = Math.min(200, Math.max(1, parseInt(limit, 10) || 50))
  const where = action ? { action } : {}

  const [logs, total] = await Promise.all([
    db.auditLog.findMany({
      where,
      include: { user: { select: { id: true, name: true, email: true, role: true } } },
      orderBy: { createdAt: 'desc' },
      skip: (pageNum - 1) * limitNum,
      take: limitNum,
    }),
    db.auditLog.count({ where }),
  ])
  res.json({ success: true, data: { logs, pagination: { page: pageNum, limit: limitNum, total } } })
})

export const getAnalytics = asyncHandler(async (req, res) => {
  const { startDate, endDate } = req.query
  const complaintWhere = {}
  if (startDate || endDate) {
    complaintWhere.createdAt = {}
    if (startDate) complaintWhere.createdAt.gte = new Date(startDate)
    if (endDate) {
      const end = new Date(endDate)
      end.setHours(23, 59, 59, 999)
      complaintWhere.createdAt.lte = end
    }
  }

  const [complaints, departments, officers, citizens, feedbackList] = await Promise.all([
    db.complaint.findMany({
      where: complaintWhere,
      include: { assignedOfficer: { select: { id: true, name: true } } },
    }),
    db.department.findMany(),
    db.officerProfile.findMany({
      include: { user: { select: { id: true, name: true } }, department: { select: { name: true } } },
    }),
    db.user.count({ where: { role: 'CITIZEN' } }),
    db.citizenFeedback.findMany(),
  ])

  const monthlyMap = {}
  const pendingMonthlyMap = {}
  const categoryMap = {}
  const deptCounts = {}
  const statusCounts = { PENDING: 0, IN_PROGRESS: 0, RESOLVED: 0, REJECTED: 0 }
  const areaMap = {}

  for (const c of complaints) {
    const m = c.createdAt.toISOString().slice(0, 7)
    monthlyMap[m] = (monthlyMap[m] || 0) + 1
    if (c.status === 'PENDING') {
      pendingMonthlyMap[m] = (pendingMonthlyMap[m] || 0) + 1
    }
    categoryMap[c.category] = (categoryMap[c.category] || 0) + 1
    if (c.departmentId) {
      deptCounts[c.departmentId] = (deptCounts[c.departmentId] || 0) + 1
    }
    statusCounts[c.status] = (statusCounts[c.status] || 0) + 1

    const addressParts = (c.address || 'Unknown').split(',').map((s) => s.trim()).filter(Boolean)
    const areaName = addressParts[addressParts.length - 1] || 'Other'
    areaMap[areaName] = (areaMap[areaName] || 0) + 1
  }

  const officerPerformance = officers.map((off) => {
    const mine = complaints.filter((c) => c.assignedOfficerId === off.userId)
    const resolved = mine.filter((c) => c.status === 'RESOLVED').length
    const inProgress = mine.filter((c) => c.status === 'IN_PROGRESS').length
    const pending = mine.filter((c) => c.status === 'PENDING').length
    return {
      name: off.user.name,
      department: off.department?.name || 'Unassigned',
      assigned: mine.length,
      resolved,
      inProgress,
      pending,
      completionRate: mine.length ? Math.round((resolved / mine.length) * 100) : 0,
    }
  })

  const resolvedTimes = complaints
    .filter((c) => c.resolvedAt && c.createdAt)
    .map((c) => (new Date(c.resolvedAt).getTime() - new Date(c.createdAt).getTime()) / (1000 * 60 * 60 * 24))
  const avgResolutionTime = resolvedTimes.length
    ? Number((resolvedTimes.reduce((a, b) => a + b, 0) / resolvedTimes.length).toFixed(1))
    : 0

  const resolutionPercentage = complaints.length
    ? Math.round((statusCounts.RESOLVED / complaints.length) * 100)
    : 0

  const avgRating = feedbackList.length
    ? Number((feedbackList.reduce((a, f) => a + f.rating, 0) / feedbackList.length).toFixed(1))
    : 0

  const allMonths = Array.from(new Set([...Object.keys(monthlyMap), ...Object.keys(pendingMonthlyMap)])).sort()

  res.json({
    success: true,
    data: {
      totalCitizens: citizens,
      totalOfficers: officers.length,
      totalDepartments: departments.length,
      totalComplaints: complaints.length,
      statusCounts,
      resolutionPercentage,
      avgResolutionTime,
      avgRating,
      feedbackCount: feedbackList.length,
      monthlyTrend: allMonths.map((name) => ({ name, value: monthlyMap[name] || 0 })),
      pendingTrend: allMonths.map((name) => ({ name, value: pendingMonthlyMap[name] || 0 })),
      departmentComplaints: departments.map((d) => ({ name: d.name.replace(' Department', ''), fullName: d.name, value: deptCounts[d.id] || 0 })),
      categoryComplaints: Object.entries(categoryMap).map(([name, value]) => ({ name, value })),
      officerPerformance,
      cityAreaComplaints: Object.entries(areaMap)
        .map(([name, value]) => ({ name, value }))
        .sort((a, b) => b.value - a.value)
        .slice(0, 10),
    },
  })
})
