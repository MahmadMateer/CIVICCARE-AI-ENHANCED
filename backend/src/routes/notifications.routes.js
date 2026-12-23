import { Router } from 'express'
import {
  listNotifications, markNotificationRead, markAllNotificationsRead, removeNotification,
} from '../controllers/notification.controller.js'
import { authenticate } from '../middleware/auth.middleware.js'

const router = Router()

router.get('/', authenticate, listNotifications)
router.put('/read-all', authenticate, markAllNotificationsRead)
router.put('/:id/read', authenticate, markNotificationRead)
router.delete('/:id', authenticate, removeNotification)

export default router
