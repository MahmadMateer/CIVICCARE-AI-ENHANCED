import { asyncHandler } from '../utils/asyncHandler.js'
import {
  getNotifications, getUnreadCount, markAsRead, markAllAsRead, deleteNotification,
} from '../services/notification.service.js'
import { logAudit } from '../services/audit.service.js'

export const listNotifications = asyncHandler(async (req, res) => {
  const { unreadOnly, limit, offset } = req.query
  const notifications = await getNotifications(req.user.id, {
    unreadOnly: unreadOnly === 'true',
    limit: parseInt(limit, 10) || 50,
    offset: parseInt(offset, 10) || 0,
  })
  const unreadCount = await getUnreadCount(req.user.id)
  res.json({ success: true, data: { notifications, unreadCount } })
})

export const markNotificationRead = asyncHandler(async (req, res) => {
  const { id } = req.params
  await markAsRead(id, req.user.id)
  await logAudit({
    userId: req.user.id,
    action: 'NOTIFICATION_READ',
    entity: 'Notification',
    entityId: id,
    ipAddress: req.ip,
    userAgent: req.get('User-Agent'),
  })
  res.json({ success: true, message: 'Notification marked as read' })
})

export const markAllNotificationsRead = asyncHandler(async (req, res) => {
  await markAllAsRead(req.user.id)
  res.json({ success: true, message: 'All notifications marked as read' })
})

export const removeNotification = asyncHandler(async (req, res) => {
  const { id } = req.params
  await deleteNotification(id, req.user.id)
  res.json({ success: true, message: 'Notification deleted' })
})
