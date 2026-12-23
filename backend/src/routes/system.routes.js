import { Router } from 'express'
import {
  getPublicConfig,
  getSystemStatus,
  listSystemSettings,
  updateSystemSetting,
  updateSystemSettingsBulk,
  uploadPlatformLogo,
  getAuditLogs,
  getAnalytics,
} from '../controllers/system.controller.js'
import { authenticate, authorize } from '../middleware/auth.middleware.js'
import { validate } from '../middleware/validate.middleware.js'
import { upload, verifyUploadedImages, handleUploadError } from '../middleware/upload.middleware.js'
import { systemSettingSchema, bulkSystemSettingsSchema } from '../validators/index.js'

const router = Router()

router.get('/public-config', getPublicConfig)
router.get('/status', authenticate, authorize('ADMIN'), getSystemStatus)
router.get('/settings', authenticate, authorize('ADMIN'), listSystemSettings)
router.put('/settings', authenticate, authorize('ADMIN'), validate(systemSettingSchema), updateSystemSetting)
router.put('/settings/bulk', authenticate, authorize('ADMIN'), validate(bulkSystemSettingsSchema), updateSystemSettingsBulk)
router.post('/logo', authenticate, authorize('ADMIN'), upload.single('logo'), handleUploadError, verifyUploadedImages, uploadPlatformLogo)
router.get('/audit-logs', authenticate, authorize('ADMIN'), getAuditLogs)
router.get('/analytics', authenticate, authorize('ADMIN'), getAnalytics)

export default router
