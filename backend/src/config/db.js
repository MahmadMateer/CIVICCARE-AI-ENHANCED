import { createRequire } from 'module'

const require = createRequire(import.meta.url)

let PrismaClientCtor = null
try {
  ({ PrismaClient: PrismaClientCtor } = require('@prisma/client'))
} catch {
  // @prisma/client not installed/generated in this environment
  PrismaClientCtor = null
}

let dbAvailable = false

function createUnavailableProxy() {
  const fail = () => {
    const err = new Error('PostgreSQL database is not connected. Configure DATABASE_URL and run Prisma generate/migrate to enable live data operations.')
    err.statusCode = 503
    err.code = 'DB_UNAVAILABLE'
    throw err
  }
  const modelHandler = {
    get: () => async () => fail(),
  }
  return new Proxy(
    {},
    {
      get: (_, prop) => {
        if (prop === '$connect') return async () => fail()
        if (prop === '$disconnect') return async () => {}
        if (prop === '$queryRaw') return async () => fail()
        if (prop === '$transaction') {
          return async (arg) => {
            if (typeof arg === 'function') return arg(createUnavailableProxy())
            return fail()
          }
        }
        if (prop === 'then') return undefined
        return new Proxy({}, modelHandler)
      },
    }
  )
}

const createClient = () => {
  if (!PrismaClientCtor || !process.env.DATABASE_URL) {
    return createUnavailableProxy()
  }
  return new PrismaClientCtor({
    log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
  })
}

let prisma

if (process.env.NODE_ENV === 'production') {
  prisma = createClient()
} else {
  if (!globalThis.__prisma) {
    globalThis.__prisma = createClient()
  }
  prisma = globalThis.__prisma
}

export const db = prisma

export function isDatabaseConfigured() {
  return Boolean(PrismaClientCtor && process.env.DATABASE_URL)
}

export function isDatabaseConnected() {
  return dbAvailable
}

export async function connectDatabase() {
  if (!PrismaClientCtor || !process.env.DATABASE_URL) {
    dbAvailable = false
    console.warn('[Database] DATABASE_URL or @prisma/client is not configured. API routes requiring PostgreSQL will return HTTP 503 until configured.')
    return false
  }
  try {
    await prisma.$connect()
    dbAvailable = true
    console.log('[Database] PostgreSQL connected successfully')
    return true
  } catch (error) {
    dbAvailable = false
    console.error('[Database] Connection failed:', error.message)
    return false
  }
}

export async function disconnectDatabase() {
  if (dbAvailable && typeof prisma.$disconnect === 'function') {
    await prisma.$disconnect().catch(() => {})
    dbAvailable = false
  }
}
