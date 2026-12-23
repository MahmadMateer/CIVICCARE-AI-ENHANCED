import { Router } from 'express'
import { submitFeedback, getComplaintFeedback, getAllFeedback } from '../controllers/feedback.controller.js'
import { authenticate, authorize } from '../middleware/auth.middleware.js'
import { validate } from '../middleware/validate.middleware.js'
import { submitFeedbackSchema } from '../validators/index.js'

const router = Router()

router.post('/', authenticate, validate(submitFeedbackSchema), submitFeedback)
router.get('/complaint/:complaintId', authenticate, getComplaintFeedback)
router.get('/', authenticate, authorize('ADMIN'), getAllFeedback)

export default router
