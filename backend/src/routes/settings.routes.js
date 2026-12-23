import { Router } from 'express'
import {
  getSettings, updateSettings, updateProfile, uploadAvatar, deleteAccount,
  getSessions, revokeSession, revokeAllSessions,
} from '../controllers/settings.controller.js'
import { authenticate } from '../middleware/auth.middleware.js'
import { validate } from '../middleware/validate.middleware.js'
import { upload, verifyUploadedImages, handleUploadError } from '../middleware/upload.middleware.js'
import { updateSettingsSchema, updateProfileSchema } from '../validators/index.js'

const router = Router()

router.get('/', authenticate, getSettings)
router.put('/', authenticate, validate(updateSettingsSchema), updateSettings)
router.put('/profile', authenticate, validate(updateProfileSchema), updateProfile)
router.post('/avatar', authenticate, upload.single('avatar'), handleUploadError, verifyUploadedImages, uploadAvatar)
router.delete('/account', authenticate, deleteAccount)
router.get('/sessions', authenticate, getSessions)
router.delete('/sessions/:sessionId', authenticate, revokeSession)
router.delete('/sessions', authenticate, revokeAllSessions)

export default router
