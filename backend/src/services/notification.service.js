import { db } from '../config/db.js'

export async function createNotification({ userId, type, title, message, relatedId, relatedType }) {
  return db.notification.create({
    data: {
      userId,
      type,
      title,
      message,
      relatedId,
      relatedType,
    },
  })
}

export async function getNotifications(userId, { unreadOnly = false, limit = 50, offset = 0 } = {}) {
  return db.notification.findMany({
    where: {
      userId,
      ...(unreadOnly ? { isRead: false } : {}),
    },
    orderBy: { createdAt: 'desc' },
    take: limit,
    skip: offset,
  })
}

export async function getUnreadCount(userId) {
  return db.notification.count({ where: { userId, isRead: false } })
}

export async function markAsRead(notificationId, userId) {
  return db.notification.updateMany({
    where: { id: notificationId, userId },
    data: { isRead: true },
  })
}

export async function markAllAsRead(userId) {
  return db.notification.updateMany({
    where: { userId, isRead: false },
    data: { isRead: true },
  })
}

export async function deleteNotification(notificationId, userId) {
  return db.notification.deleteMany({
    where: { id: notificationId, userId },
  })
}
