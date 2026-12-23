import { Router } from 'express'
import { getPublicOverview, verifyComplaintReference } from '../controllers/public.controller.js'

const router = Router()

router.get('/overview', getPublicOverview)
router.get('/verify/:reference', verifyComplaintReference)

export default router
