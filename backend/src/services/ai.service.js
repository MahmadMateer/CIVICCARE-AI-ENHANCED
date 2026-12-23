import { db } from '../config/db.js'
import { validateSafeExternalUrl } from '../utils/security.js'

const DEFAULT_SYSTEM_PROMPT = `You are CIVICCARE Assistant, an AI helper for a civic issue reporting platform serving Indian cities.

Your role:
- Help citizens understand civic services and how to report problems
- Explain complaint statuses (Pending, In Progress, Resolved, Rejected)
- Guide users through the reporting process
- Explain which department handles which type of issue
- Provide official department contact details and general CIVICCARE platform help

Important safety rules:
- Never invent complaint statuses or claim an officer has visited unless recorded in the database
- Never guarantee resolution dates without verified information
- Never ask for passwords, OTPs, or unnecessary personal information
- Always identify yourself as an AI assistant
- If an issue cannot be resolved here, guide the citizen to official support channels
- Keep responses concise, accurate, and helpful`

export async function getAiConfig() {
  const keys = [
    'ai_enabled',
    'ai_provider',
    'ai_model',
    'ai_system_prompt',
    'ai_max_tokens',
    'ai_temperature',
    'ai_rate_limit',
    'openai_api_key',
    'openai_base_url',
  ]
  const rows = await db.systemSettings.findMany({ where: { key: { in: keys } } }).catch(() => [])
  const map = Object.fromEntries(rows.map((r) => [r.key, r.value]))

  const enabled = (map.ai_enabled ?? process.env.AI_ENABLED ?? 'true') !== 'false'
  const apiKey = (map.openai_api_key || process.env.OPENAI_API_KEY || '').trim()
  const configuredProvider = (map.ai_provider || process.env.AI_PROVIDER || 'demo').toLowerCase()
  const demo = !enabled || configuredProvider === 'demo' || !apiKey

  return {
    enabled,
    provider: demo ? 'demo' : configuredProvider,
    configuredProvider,
    model: map.ai_model || process.env.AI_MODEL || 'civiccare-assistant-v1',
    systemPrompt: map.ai_system_prompt || process.env.AI_SYSTEM_PROMPT || DEFAULT_SYSTEM_PROMPT,
    maxTokens: Math.min(Math.max(parseInt(map.ai_max_tokens || process.env.AI_MAX_TOKENS || '500', 10) || 500, 50), 2000),
    temperature: Math.min(Math.max(parseFloat(map.ai_temperature || process.env.AI_TEMPERATURE || '0.7') || 0.7, 0), 1.5),
    rateLimit: parseInt(map.ai_rate_limit || process.env.AI_RATE_LIMIT_MAX || '30', 10) || 30,
    baseUrl: (map.openai_base_url || process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/+$/, ''),
    apiKey,
    hasApiKey: Boolean(apiKey),
    demo,
  }
}

export async function isDemoMode() {
  const cfg = await getAiConfig()
  return cfg.demo
}

export function extractIntent(message) {
  const lower = message.toLowerCase()
  const intents = [
    ['update_complaint', ['update my complaint', 'update complaint', 'edit complaint', 'modify complaint', 'change complaint', 'how can i update']],
    ['track_complaint', ['where is my complaint', 'track', 'complaint status', 'my complaint', 'cc-20', 'status of', 'latest update', 'how do i track']],
    ['status_explain', ['what does in progress', 'in progress mean', 'what does pending', 'what does resolved', 'what does rejected', 'statuses mean', 'status mean']],
    ['contact_department', ['contact', 'phone', 'email', 'reach department', 'helpline', 'call department', 'concerned department']],
    ['department_info', ['which department', 'department handles', 'responsible for', 'departments']],
    ['report_problem', ['report', 'pothole', 'garbage', 'streetlight', 'drainage', 'water leak', 'broken road', 'trash', 'sewage', 'submit a complaint', 'file a complaint']],
    ['general_info', ['civiccare', 'how does', 'platform', 'help', 'faq', 'what can you do']],
    ['greeting', ['hello', 'hi', 'hey', 'good morning', 'good afternoon', 'good evening', 'namaste']],
  ]

  for (const [intent, keywords] of intents) {
    if (keywords.some((kw) => lower.includes(kw))) {
      return intent
    }
  }
  return 'general_inquiry'
}

async function getSafeContextForUser(userId, message) {
  const complaintNumberMatch = message.match(/\bCC-\d{4}-\d+\b/i)
  const targetNumber = complaintNumberMatch ? complaintNumberMatch[0].toUpperCase() : null

  const [complaints, departments, supportSettings] = await Promise.all([
    db.complaint.findMany({
      where: {
        citizenId: userId,
        ...(targetNumber ? { complaintNumber: targetNumber } : {}),
      },
      include: {
        department: { select: { name: true, contactEmail: true, contactPhone: true } },
        statusHistory: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
      orderBy: { createdAt: 'desc' },
      take: 5,
    }),
    db.department.findMany({
      where: { isActive: true },
      select: { name: true, description: true, head: true, contactEmail: true, contactPhone: true },
      orderBy: { name: 'asc' },
    }),
    db.systemSettings.findMany({
      where: { key: { in: ['contact_email', 'contact_phone', 'platform_name'] } },
    }),
  ])

  const supportMap = Object.fromEntries(supportSettings.map((s) => [s.key, s.value]))

  return {
    targetNumber,
    complaints,
    departments,
    supportEmail: supportMap.contact_email || 'support@civiccare.in',
    supportPhone: supportMap.contact_phone || '1800 202 2026',
  }
}

function formatComplaintSummary(c) {
  const statusLabel = c.status.replace('_', ' ')
  const dateStr = new Date(c.createdAt).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
  const deptName = c.department?.name || 'Awaiting department assignment'
  const latestHistory = c.statusHistory?.[0]?.remarks || c.remarks || 'No status remarks recorded yet.'
  return {
    id: c.id,
    complaintNumber: c.complaintNumber,
    title: c.title,
    category: c.category,
    date: dateStr,
    department: deptName,
    status: statusLabel,
    latestUpdate: latestHistory,
    link: `/citizen/track/${c.complaintNumber}`,
  }
}

function buildSmartResponse({ message, intent, context, demo }) {
  const { complaints, departments, targetNumber, supportEmail, supportPhone } = context
  const lower = message.toLowerCase()
  const actions = []
  let complaintCards = []

  if (intent === 'track_complaint') {
    if (!complaints.length) {
      return {
        content: targetNumber
          ? `I am CIVICCARE Assistant (AI). I could not find complaint **${targetNumber}** under your account. Please verify the Complaint ID or view all of your submitted complaints in **My Complaints**.`
          : `I am CIVICCARE Assistant (AI). You don't have any complaints recorded under your account yet. Would you like to report a new civic issue?`,
        actions: [
          { type: 'navigate', label: 'My Complaints', to: '/citizen/complaints' },
          { type: 'navigate', label: 'Report a Problem', to: '/citizen/report' },
        ],
        complaints: [],
        intent,
        demo,
      }
    }

    complaintCards = complaints.map(formatComplaintSummary)
    const lines = complaintCards.map(
      (c) =>
        `• **${c.complaintNumber}** — ${c.title}\n  Category: ${c.category} | Date: ${c.date}\n  Department: ${c.department} | Status: **${c.status}**\n  Latest update: ${c.latestUpdate}`
    )

    return {
      content: `I am CIVICCARE Assistant (AI). Here ${complaintCards.length === 1 ? 'is your complaint' : `are your latest ${complaintCards.length} complaints`} from your account:\n\n${lines.join('\n\n')}\n\nClick any complaint below to view full details, map coordinates, and timeline.`,
      actions: complaintCards.map((c) => ({
        type: 'navigate',
        label: `View ${c.complaintNumber}`,
        to: c.link,
      })),
      complaints: complaintCards,
      intent,
      demo,
    }
  }

  if (intent === 'report_problem') {
    let deptHint = ''
    if (lower.includes('pothole') || lower.includes('road')) {
      deptHint = 'Issues involving potholes or damaged roads are typically handled by the **Road Maintenance Department**.'
    } else if (lower.includes('garbage') || lower.includes('waste') || lower.includes('trash')) {
      deptHint = 'Garbage and public cleanliness complaints are handled by the **Sanitation Department**.'
    } else if (lower.includes('water')) {
      deptHint = 'Water leakage or supply issues are handled by the **Water Supply Department**.'
    } else if (lower.includes('streetlight') || lower.includes('light') || lower.includes('electric')) {
      deptHint = 'Streetlight and electrical pole issues are handled by the **Electrical Department**.'
    } else if (lower.includes('drain') || lower.includes('flood') || lower.includes('sewage')) {
      deptHint = 'Stormwater drain and flooding issues are handled by the **Drainage Department**.'
    }

    return {
      content: `I am CIVICCARE Assistant (AI). ${deptHint ? deptHint + '\n\n' : ''}To report this issue safely with your confirmation:\n1. Open **Report a Problem**\n2. Capture or upload a clear photograph\n3. Review the title, category, and description\n4. Capture your GPS location or enter the address\n5. Click **Submit Complaint** to confirm\n\nI will never submit a complaint without your confirmation. Use the button below to open the reporting form.`,
      actions: [{ type: 'navigate', label: 'Open Report a Problem', to: '/citizen/report' }],
      complaints: [],
      intent,
      demo,
    }
  }

  if (intent === 'update_complaint') {
    return {
      content: `I am CIVICCARE Assistant (AI). Once submitted, citizen complaint core evidence (original photo and GPS coordinates) is preserved for audit integrity. You can view remarks and timeline updates in **Track Complaint**, submit feedback once it is **Resolved**, or contact the assigned department if additional details need to be shared.\n\nSupport: ${supportEmail} | ${supportPhone}`,
      actions: [{ type: 'navigate', label: 'Go to My Complaints', to: '/citizen/complaints' }],
      complaints: [],
      intent,
      demo,
    }
  }

  if (intent === 'status_explain') {
    return {
      content: `I am CIVICCARE Assistant (AI). Here is what each CIVICCARE complaint status means:\n\n• **Pending** — Your complaint is registered and awaiting municipal review/department assignment.\n• **In Progress** — An officer/department is actively working on your complaint.\n• **Resolved** — The issue has been addressed and a resolution report has been submitted.\n• **Rejected** — The complaint could not be acted upon; check official remarks for the reason.\n\nI cannot guarantee resolution dates or assume an officer has visited unless recorded in your complaint timeline.`,
      actions: [{ type: 'navigate', label: 'Track a Complaint', to: '/citizen/track' }],
      complaints: [],
      intent,
      demo,
    }
  }

  if (intent === 'department_info' || intent === 'contact_department') {
    const matching = departments.filter((d) => {
      if (lower.includes('garbage') || lower.includes('waste')) return d.name.toLowerCase().includes('sanitation')
      if (lower.includes('road') || lower.includes('pothole')) return d.name.toLowerCase().includes('road')
      if (lower.includes('water')) return d.name.toLowerCase().includes('water')
      if (lower.includes('light') || lower.includes('electric')) return d.name.toLowerCase().includes('electrical')
      if (lower.includes('drain')) return d.name.toLowerCase().includes('drainage')
      return false
    })
    const list = matching.length ? matching : departments.slice(0, 6)
    const formatted = list
      .map(
        (d) =>
          `• **${d.name}**${d.description ? ` — ${d.description}` : ''}\n  Email: ${d.contactEmail || supportEmail} | Phone: ${d.contactPhone || supportPhone}`
      )
      .join('\n\n')

    return {
      content: `I am CIVICCARE Assistant (AI). Here are the active municipal departments and official contacts from our directory:\n\n${formatted}\n\nGeneral CivicCare Support: **${supportEmail}** · **${supportPhone}**`,
      actions: [{ type: 'navigate', label: 'View My Complaints', to: '/citizen/complaints' }],
      complaints: [],
      intent,
      demo,
    }
  }

  if (intent === 'greeting') {
    return {
      content: `Hello! I am CIVICCARE Assistant, an AI helper for civic issue reporting and tracking.\n\nI can help you:\n• Check the status of your complaints ("Where is my complaint?")\n• Guide you to report potholes, garbage, streetlights, drainage, or water leaks\n• Explain complaint statuses like **In Progress**\n• Share official municipal department contact details`,
      actions,
      complaints: [],
      intent,
      demo,
    }
  }

  return {
    content: `I am CIVICCARE Assistant (AI). I can help you report civic issues, track your existing complaints, explain statuses, and share official department contacts (${supportEmail} · ${supportPhone}).\n\nTry asking:\n• "Where is my complaint?"\n• "How can I report a road problem?"\n• "Which department handles garbage problems?"\n• "What does In Progress mean?"`,
    actions: [{ type: 'navigate', label: 'Report a Problem', to: '/citizen/report' }],
    complaints: [],
    intent,
    demo,
  }
}

export async function generateResponse({ message, conversationId, userId }) {
  const cfg = await getAiConfig()
  const intent = extractIntent(message)
  const context = await getSafeContextForUser(userId, message)

  if (!cfg.enabled) {
    return {
      content: `I am CIVICCARE Assistant (AI). The AI service is currently disabled by the platform administrator. Please use **My Complaints** to track issues or contact support at ${context.supportEmail} (${context.supportPhone}).`,
      intent,
      demo: true,
      actions: [{ type: 'navigate', label: 'My Complaints', to: '/citizen/complaints' }],
      complaints: [],
    }
  }

  const structuredFallback = buildSmartResponse({ message, intent, context, demo: cfg.demo })

  if (cfg.demo) {
    return structuredFallback
  }

  try {
    const history = conversationId
      ? await db.chatMessage.findMany({
          where: { conversationId },
          orderBy: { createdAt: 'desc' },
          take: 8,
        })
      : []

    // Only share non-PII civic context (no email/phone/password/citizen personal details)
    const sanitizedComplaints = context.complaints.map(formatComplaintSummary)
    const sanitizedDepts = context.departments.map((d) => ({
      name: d.name,
      contactEmail: d.contactEmail,
      contactPhone: d.contactPhone,
    }))

    const contextBlock = `Verified database context for this request (do not invent anything outside this):
- Citizen's authorized complaints: ${JSON.stringify(sanitizedComplaints)}
- Active municipal departments: ${JSON.stringify(sanitizedDepts)}
- Official support: ${context.supportEmail}, ${context.supportPhone}`

    const messages = [
      { role: 'system', content: `${cfg.systemPrompt}\n\n${contextBlock}` },
      ...history
        .reverse()
        .filter((m) => m.role === 'USER' || m.role === 'ASSISTANT')
        .map((m) => ({ role: m.role.toLowerCase(), content: m.content })),
      { role: 'user', content: message },
    ]

    const safeUrlCheck = validateSafeExternalUrl(cfg.baseUrl)
    if (!safeUrlCheck.ok) {
      throw new Error(`Blocked unsafe AI provider URL: ${safeUrlCheck.reason}`)
    }

    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 15000)

    const response = await fetch(`${safeUrlCheck.url}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.apiKey}`,
      },
      body: JSON.stringify({
        model: cfg.model === 'civiccare-assistant-v1' ? 'gpt-4o-mini' : cfg.model,
        messages,
        max_tokens: cfg.maxTokens,
        temperature: cfg.temperature,
      }),
      signal: controller.signal,
    })
    clearTimeout(timeout)

    if (!response.ok) {
      throw new Error(`Provider returned HTTP ${response.status}`)
    }

    const json = await response.json()
    const content = json?.choices?.[0]?.message?.content?.trim()
    if (!content) {
      throw new Error('Empty response from AI provider')
    }

    return {
      content,
      intent,
      demo: false,
      actions: structuredFallback.actions,
      complaints: structuredFallback.complaints,
    }
  } catch (error) {
    console.error('[AI Service] Provider error, using fallback:', error.message)
    return {
      ...structuredFallback,
      demo: true,
      fallbackUsed: true,
    }
  }
}

export async function analyzeComplaintDraft({ title = '', description = '', filename = '' }) {
  const combined = `${title} ${description} ${filename}`.toLowerCase()

  const rules = [
    {
      keywords: ['garbage', 'waste', 'trash', 'dump', 'litter', 'bin', 'sanitation'],
      issue: 'Accumulated Garbage / Waste',
      category: 'Sanitation',
      department: 'Sanitation Department',
      priority: 'MEDIUM',
      description: 'Accumulated solid waste reported at the location requires sanitation crew clearance and bin servicing.',
    },
    {
      keywords: ['water', 'leak', 'pipe', 'tap', 'burst', 'supply'],
      issue: 'Water Pipeline Leakage',
      category: 'Water Supply',
      department: 'Water Supply Department',
      priority: 'HIGH',
      description: 'A municipal water pipeline leak is causing water wastage and localized flooding. Urgent plumbing inspection is requested.',
    },
    {
      keywords: ['light', 'lamp', 'pole', 'dark', 'electric', 'wire', 'spark'],
      issue: 'Non-Functional Streetlight / Electrical Hazard',
      category: 'Electrical',
      department: 'Electrical Department',
      priority: 'MEDIUM',
      description: 'Street lighting or municipal electrical infrastructure is malfunctioning, affecting evening visibility and public safety.',
    },
    {
      keywords: ['drain', 'flood', 'gutter', 'culvert', 'sewage', 'overflow', 'clog'],
      issue: 'Blocked / Overflowing Stormwater Drain',
      category: 'Drainage',
      department: 'Drainage Department',
      priority: 'HIGH',
      description: 'An overflowing or blocked stormwater drain is creating waterlogging and hygiene concerns. Desilting is requested.',
    },
  ]

  const matched = rules.find((r) => r.keywords.some((kw) => combined.includes(kw))) || {
    issue: 'Road Damage / Pothole',
    category: 'Road Maintenance',
    department: 'Road Maintenance Department',
    priority: 'HIGH',
    description: 'A damaged section of road requires inspection and surface repair to ensure commuter safety.',
  }

  return {
    ...matched,
    confidence: null,
    demo: true,
    note: 'Demo AI suggestion based on complaint context (no vision model connected). Please review before submitting.',
  }
}

export async function saveMessage({ conversationId, role, content, intent, metadata }) {
  return db.chatMessage.create({
    data: {
      conversationId,
      role,
      content,
      intent,
      metadata: metadata ? JSON.parse(JSON.stringify(metadata)) : undefined,
    },
  })
}

export async function getOrCreateConversation(userId, conversationId) {
  if (conversationId) {
    const existing = await db.chatConversation.findUnique({ where: { id: conversationId } })
    if (existing && existing.userId === userId) {
      return existing
    }
  }
  return db.chatConversation.create({
    data: { userId, title: 'CIVICCARE Assistant' },
  })
}
