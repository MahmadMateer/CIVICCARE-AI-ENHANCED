import { db } from '../config/db.js'

export async function logAudit({ userId, action, entity, entityId, details, ipAddress, userAgent }) {
  return db.auditLog.create({
    data: {
      userId,
      action,
      entity,
      entityId,
      details: details ? JSON.parse(JSON.stringify(details)) : undefined,
      ipAddress,
      userAgent,
    },
  })
}

export async function getAuditLogs({ limit = 100, offset = 0, userId, action, entity } = {}) {
  return db.auditLog.findMany({
    where: {
      ...(userId ? { userId } : {}),
      ...(action ? { action } : {}),
      ...(entity ? { entity } : {}),
    },
    include: {
      user: { select: { id: true, name: true, email: true, role: true } },
    },
    orderBy: { createdAt: 'desc' },
    take: limit,
    skip: offset,
  })
}
