import { Router } from 'express'
import {
  getDashboardStats, getProfile, getComplaintStatsChart, getDepartmentsForCitizen,
} from '../controllers/citizen.controller.js'
import { authenticate } from '../middleware/auth.middleware.js'

const router = Router()

router.get('/dashboard-stats', authenticate, getDashboardStats)
router.get('/profile', authenticate, getProfile)
router.get('/stats-chart', authenticate, getComplaintStatsChart)
router.get('/departments', authenticate, getDepartmentsForCitizen)

export default router
