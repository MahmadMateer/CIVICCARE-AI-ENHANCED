import { Router } from 'express'
import {
  createComplaint, getMyComplaints, getComplaintById,
  updateComplaint, getAllComplaints, cancelComplaint, deleteComplaint,
} from '../controllers/complaint.controller.js'
import { authenticate, authorize } from '../middleware/auth.middleware.js'
import { upload, verifyUploadedImages, handleUploadError } from '../middleware/upload.middleware.js'
import { validate } from '../middleware/validate.middleware.js'
import { createComplaintSchema, updateComplaintSchema } from '../validators/index.js'

const router = Router()

router.post('/', authenticate, upload.single('image'), handleUploadError, verifyUploadedImages, validate(createComplaintSchema), createComplaint)
router.get('/my', authenticate, getMyComplaints)
router.get('/', authenticate, authorize('ADMIN', 'OFFICER'), getAllComplaints)
router.get('/:id', authenticate, getComplaintById)
router.patch('/:id', authenticate, validate(updateComplaintSchema), updateComplaint)
router.post('/:id/cancel', authenticate, cancelComplaint)
router.delete('/:id', authenticate, deleteComplaint)

export default router
