import { AppError } from '../utils/appError.js'
import { asyncHandler } from '../utils/asyncHandler.js'
import { db } from '../config/db.js'
import {
  generateResponse,
  saveMessage,
  getOrCreateConversation,
  extractIntent,
  getAiConfig,
  analyzeComplaintDraft,
} from '../services/ai.service.js'
import { logAudit } from '../services/audit.service.js'
import { validateSafeExternalUrl } from '../utils/security.js'

export const chat = asyncHandler(async (req, res) => {
  const { message, conversationId } = req.body
  const userId = req.user.id

  const conversation = await getOrCreateConversation(userId, conversationId)

  await saveMessage({
    conversationId: conversation.id,
    role: 'USER',
    content: message,
  })

  let aiResponse
  try {
    aiResponse = await generateResponse({ message, conversationId: conversation.id, userId })
  } catch {
    aiResponse = {
      content: 'I am currently unable to process your request. Please try again later or contact support@civiccare.in.',
      intent: 'error',
      demo: true,
      actions: [],
      complaints: [],
    }
  }

  await saveMessage({
    conversationId: conversation.id,
    role: 'ASSISTANT',
    content: aiResponse.content,
    intent: aiResponse.intent,
    metadata: {
      demo: aiResponse.demo,
      actions: aiResponse.actions || [],
      complaints: aiResponse.complaints || [],
    },
  })

  await db.chatConversation.update({
    where: { id: conversation.id },
    data: { updatedAt: new Date() },
  })

  await logAudit({
    userId,
    action: 'AI_CHAT',
    entity: 'ChatMessage',
    entityId: conversation.id,
    details: { intent: aiResponse.intent, demo: aiResponse.demo },
    ipAddress: req.ip,
    userAgent: req.get('User-Agent'),
  })

  res.json({
    success: true,
    data: {
      conversationId: conversation.id,
      response: aiResponse.content,
      intent: aiResponse.intent,
      demo: aiResponse.demo,
      fallbackUsed: Boolean(aiResponse.fallbackUsed),
      actions: aiResponse.actions || [],
      complaints: aiResponse.complaints || [],
    },
  })
})

export const getHistory = asyncHandler(async (req, res, next) => {
  const { conversationId } = req.query

  const conversations = await db.chatConversation.findMany({
    where: { userId: req.user.id },
    orderBy: { updatedAt: 'desc' },
    take: 20,
  })

  let activeId = conversationId
  if (!activeId && conversations.length > 0) {
    activeId = conversations[0].id
  }

  let messages = []
  if (activeId) {
    const conv = await db.chatConversation.findFirst({
      where: { id: activeId, userId: req.user.id },
    })
    if (!conv) {
      return next(new AppError('Conversation not found.', 404))
    }
    messages = await db.chatMessage.findMany({
      where: { conversationId: activeId },
      orderBy: { createdAt: 'asc' },
    })
  }

  res.json({
    success: true,
    data: { activeConversationId: activeId || null, conversations, messages },
  })
})

export const deleteHistory = asyncHandler(async (req, res, next) => {
  const conversationId = req.params.conversationId || req.query.conversationId

  if (conversationId) {
    const conversation = await db.chatConversation.findFirst({
      where: { id: conversationId, userId: req.user.id },
    })
    if (!conversation) {
      return next(new AppError('Conversation not found.', 404))
    }
    await db.chatMessage.deleteMany({ where: { conversationId } })
    await db.chatConversation.delete({ where: { id: conversationId } })
    await logAudit({
      userId: req.user.id,
      action: 'AI_CHAT_DELETE',
      entity: 'ChatConversation',
      entityId: conversationId,
      ipAddress: req.ip,
      userAgent: req.get('User-Agent'),
    })
    return res.json({ success: true, message: 'Conversation deleted successfully' })
  }

  const userConvs = await db.chatConversation.findMany({
    where: { userId: req.user.id },
    select: { id: true },
  })
  const ids = userConvs.map((c) => c.id)
  if (ids.length) {
    await db.chatMessage.deleteMany({ where: { conversationId: { in: ids } } })
    await db.chatConversation.deleteMany({ where: { id: { in: ids } } })
  }

  await logAudit({
    userId: req.user.id,
    action: 'AI_CHAT_CLEAR_ALL',
    entity: 'ChatConversation',
    entityId: req.user.id,
    ipAddress: req.ip,
    userAgent: req.get('User-Agent'),
  })

  res.json({ success: true, message: 'Chat history cleared successfully' })
})

export const intent = asyncHandler(async (req, res) => {
  const { message } = req.body
  const detectedIntent = extractIntent(message)
  res.json({ success: true, data: { intent: detectedIntent, message } })
})

export const analyzeDraft = asyncHandler(async (req, res) => {
  const result = await analyzeComplaintDraft(req.body || {})
  res.json({ success: true, data: result })
})

export const aiStatus = asyncHandler(async (req, res) => {
  const cfg = await getAiConfig()
  res.json({
    success: true,
    data: {
      enabled: cfg.enabled,
      provider: cfg.provider,
      configuredProvider: cfg.configuredProvider,
      model: cfg.model,
      maxTokens: cfg.maxTokens,
      rateLimit: cfg.rateLimit,
      hasApiKey: cfg.hasApiKey,
      demo: cfg.demo,
      message: !cfg.enabled
        ? 'AI Assistant is currently disabled by administrator.'
        : cfg.demo
          ? 'Running in demo mode. Configure OPENAI_API_KEY and set provider to OpenAI for live LLM responses.'
          : 'AI service is connected.',
    },
  })
})

export const testAiConnection = asyncHandler(async (req, res) => {
  const cfg = await getAiConfig()
  if (!cfg.enabled) {
    return res.json({
      success: true,
      data: { connected: false, demo: true, message: 'AI chatbot is disabled in settings.' },
    })
  }
  if (cfg.demo) {
    return res.json({
      success: true,
      data: {
        connected: false,
        demo: true,
        message: 'Running in demo mode — no live LLM API key configured.',
      },
    })
  }

  const safeUrlCheck = validateSafeExternalUrl(cfg.baseUrl)
  if (!safeUrlCheck.ok) {
    return res.status(400).json({
      success: false,
      data: { connected: false, demo: false, message: `Invalid AI provider URL: ${safeUrlCheck.reason}` },
    })
  }

  try {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 10000)
    const response = await fetch(`${safeUrlCheck.url}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.apiKey}`,
      },
      body: JSON.stringify({
        model: cfg.model === 'civiccare-assistant-v1' ? 'gpt-4o-mini' : cfg.model,
        messages: [{ role: 'user', content: 'Respond with OK.' }],
        max_tokens: 10,
      }),
      signal: controller.signal,
    })
    clearTimeout(timeout)

    if (!response.ok) {
      return res.json({
        success: false,
        data: { connected: false, demo: false, message: `Provider returned HTTP ${response.status}` },
      })
    }

    res.json({
      success: true,
      data: { connected: true, demo: false, message: 'AI service connection verified successfully.' },
    })
  } catch (error) {
    res.json({
      success: false,
      data: { connected: false, demo: false, message: error.message || 'Connection failed' },
    })
  }
})
