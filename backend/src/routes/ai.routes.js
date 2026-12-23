import { Router } from 'express'
import {
  chat, getHistory, deleteHistory, intent, aiStatus, testAiConnection, analyzeDraft,
} from '../controllers/ai.controller.js'
import { authenticate, authorize } from '../middleware/auth.middleware.js'
import { aiRateLimiter } from '../middleware/rateLimit.middleware.js'
import { validate } from '../middleware/validate.middleware.js'
import { chatSchema, intentSchema } from '../validators/index.js'

const router = Router()

router.post('/chat', authenticate, aiRateLimiter, validate(chatSchema), chat)
router.get('/chat/history', authenticate, getHistory)
router.delete('/chat/history', authenticate, deleteHistory)
router.delete('/chat/history/:conversationId', authenticate, deleteHistory)
router.post('/intent', authenticate, aiRateLimiter, validate(intentSchema), intent)
router.post('/chat/intent', authenticate, aiRateLimiter, validate(intentSchema), intent)
router.post('/analyze', authenticate, aiRateLimiter, analyzeDraft)
router.get('/status', authenticate, aiStatus)
router.post('/test', authenticate, authorize('ADMIN'), testAiConnection)

export default router
