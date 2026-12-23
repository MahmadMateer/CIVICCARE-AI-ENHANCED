import { Router } from 'express'
import {
  getOfficerProfile,
  updateOfficerAvailability,
  getMyAssignedComplaints,
  acceptAssignment,
  startWork,
  addInspectionUpdate,
  submitResolution,
  getOfficerDashboardStats,
} from '../controllers/officer.controller.js'
import { authenticate, authorize } from '../middleware/auth.middleware.js'
import { upload, verifyUploadedImages, handleUploadError } from '../middleware/upload.middleware.js'
import { validate } from '../middleware/validate.middleware.js'
import {
  updateOfficerAvailabilitySchema,
  startWorkSchema,
  inspectionUpdateSchema,
  resolutionSubmissionSchema,
} from '../validators/index.js'

const router = Router()

router.use(authenticate, authorize('OFFICER'))

router.get('/profile', getOfficerProfile)
router.put('/availability', validate(updateOfficerAvailabilitySchema), updateOfficerAvailability)
router.get('/complaints', getMyAssignedComplaints)
router.post('/complaints/:id/accept', acceptAssignment)
router.post('/complaints/:id/start', validate(startWorkSchema), startWork)
router.post('/complaints/:id/inspection', upload.array('images', 5), handleUploadError, verifyUploadedImages, validate(inspectionUpdateSchema), addInspectionUpdate)
router.post(
  '/complaints/:id/resolution',
  upload.fields([
    { name: 'resolutionImage', maxCount: 1 },
    { name: 'beforeImage', maxCount: 1 },
    { name: 'afterImage', maxCount: 1 },
  ]),
  handleUploadError,
  verifyUploadedImages,
  validate(resolutionSubmissionSchema),
  submitResolution
)
router.get('/dashboard-stats', getOfficerDashboardStats)

export default router
