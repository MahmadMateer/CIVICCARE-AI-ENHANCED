import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import path from 'node:path'

import {
  isValidUuid,
  generateComplaintNumber,
  validateComplaintTransition,
  validateSafeExternalUrl,
  detectImageTypeFromBuffer,
  resolveSafeUploadPath,
  sanitizeCsvCell,
} from '../backend/src/utils/security.js'
import {
  registerSchema,
  createComplaintSchema,
  verifyComplaintSchema,
  resolutionSubmissionSchema,
  assignmentCreateSchema,
} from '../backend/src/validators/index.js'
import app from '../backend/src/app.js'

// ============================================================================
// 1. Complaint Workflow & Role-Based Transition Guards
// ============================================================================
test('citizens cannot modify official complaint status', () => {
  const res = validateComplaintTransition({
    currentStatus: 'PENDING',
    nextStatus: 'IN_PROGRESS',
    role: 'CITIZEN',
  })
  assert.equal(res.allowed, false)
})

test('officers cannot directly mark a complaint RESOLVED or REJECTED', () => {
  const resolveAttempt = validateComplaintTransition({
    currentStatus: 'IN_PROGRESS',
    nextStatus: 'RESOLVED',
    role: 'OFFICER',
    hasResolutionSubmission: true,
  })
  assert.equal(resolveAttempt.allowed, false)

  const rejectAttempt = validateComplaintTransition({
    currentStatus: 'PENDING',
    nextStatus: 'REJECTED',
    role: 'OFFICER',
  })
  assert.equal(rejectAttempt.allowed, false)
})

test('officers can move PENDING complaint to IN_PROGRESS', () => {
  const res = validateComplaintTransition({
    currentStatus: 'PENDING',
    nextStatus: 'IN_PROGRESS',
    role: 'OFFICER',
  })
  assert.equal(res.allowed, true)
})

test('admins cannot mark complaint RESOLVED without a submitted resolution', () => {
  const res = validateComplaintTransition({
    currentStatus: 'IN_PROGRESS',
    nextStatus: 'RESOLVED',
    role: 'ADMIN',
    hasResolutionSubmission: false,
  })
  assert.equal(res.allowed, false)
})

test('admins can approve RESOLVED only after resolution submission', () => {
  const res = validateComplaintTransition({
    currentStatus: 'IN_PROGRESS',
    nextStatus: 'RESOLVED',
    role: 'ADMIN',
    hasResolutionSubmission: true,
  })
  assert.equal(res.allowed, true)
})

test('closed complaints reject direct transitions for all roles', () => {
  for (const status of ['RESOLVED', 'REJECTED']) {
    for (const role of ['CITIZEN', 'OFFICER', 'ADMIN']) {
      const res = validateComplaintTransition({
        currentStatus: status,
        nextStatus: 'IN_PROGRESS',
        role,
      })
      assert.equal(res.allowed, false)
    }
  }
})

// ============================================================================
// 2. Cryptographic Complaint Number & UUID Checks
// ============================================================================
test('generateComplaintNumber produces unique CSPRNG identifiers', () => {
  const seen = new Set()
  for (let i = 0; i < 200; i += 1) {
    const id = generateComplaintNumber(2026)
    assert.match(id, /^CC-2026-[0-9A-F]{6}$/)
    assert.equal(seen.has(id), false)
    seen.add(id)
  }
})

test('isValidUuid validates UUIDs strictly', () => {
  assert.equal(isValidUuid('550e8400-e29b-41d4-a716-446655440000'), true)
  assert.equal(isValidUuid('not-a-uuid'), false)
  assert.equal(isValidUuid('../etc/passwd'), false)
})

// ============================================================================
// 3. File Upload Magic-Byte Validation & Path Traversal Confinement
// ============================================================================
test('detectImageTypeFromBuffer verifies genuine image headers and rejects spoofed files', () => {
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01])
  assert.deepEqual(detectImageTypeFromBuffer(jpeg), { ext: '.jpg', mime: 'image/jpeg' })

  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d])
  assert.deepEqual(detectImageTypeFromBuffer(png), { ext: '.png', mime: 'image/png' })

  const gif = Buffer.from('GIF89a\x01\x00\x01\x00\x00\x00', 'binary')
  assert.deepEqual(detectImageTypeFromBuffer(gif), { ext: '.gif', mime: 'image/gif' })

  const webp = Buffer.from('RIFF\x24\x00\x00\x00WEBPVP8 ', 'binary')
  assert.deepEqual(detectImageTypeFromBuffer(webp), { ext: '.webp', mime: 'image/webp' })

  const fakeJpg = Buffer.from('<script>alert(1)</script>')
  assert.equal(detectImageTypeFromBuffer(fakeJpg), null)
})

test('resolveSafeUploadPath blocks traversal and confines paths inside upload dir', () => {
  const base = path.resolve('/tmp/civiccare-uploads-test')
  assert.equal(resolveSafeUploadPath(base, '../package.json'), null)
  assert.equal(resolveSafeUploadPath(base, '..\\secret.env'), null)
  assert.equal(resolveSafeUploadPath(base, 'sub/file.png'), null)
  assert.equal(resolveSafeUploadPath(base, 'file.png\0.jpg'), null)

  const ok = resolveSafeUploadPath(base, 'civiccare-123.png')
  assert.equal(ok, path.resolve(base, 'civiccare-123.png'))
})

// ============================================================================
// 4. Outbound Provider URL Validation (Blocks Internal/Private Hosts)
// ============================================================================
test('validateSafeExternalUrl allows public HTTPS endpoints and blocks private/internal targets', () => {
  assert.equal(validateSafeExternalUrl('https://api.openai.com/v1').ok, true)
  assert.equal(validateSafeExternalUrl('http://api.openai.com/v1').ok, false)
  assert.equal(validateSafeExternalUrl('https://localhost/v1').ok, false)
  assert.equal(validateSafeExternalUrl('https://127.0.0.1/v1').ok, false)
  assert.equal(validateSafeExternalUrl('https://169.254.169.254/latest/meta-data/').ok, false)
  assert.equal(validateSafeExternalUrl('https://10.0.0.5/api').ok, false)
  assert.equal(validateSafeExternalUrl('https://192.168.1.10/api').ok, false)
  assert.equal(validateSafeExternalUrl('https://172.16.0.1/api').ok, false)
  assert.equal(validateSafeExternalUrl('https://internal.service.local/api').ok, false)
})

// ============================================================================
// 5. CSV Formula Injection Neutralization
// ============================================================================
test('sanitizeCsvCell neutralizes spreadsheet formula prefixes and escapes quotes', () => {
  assert.equal(sanitizeCsvCell('=CMD|"/C calc"!A0'), '"\'=CMD|""/C calc""!A0"')
  assert.equal(sanitizeCsvCell('+SUM(A1:A2)'), '"\'+SUM(A1:A2)"')
  assert.equal(sanitizeCsvCell('-1+2'), '"\'-1+2"')
  assert.equal(sanitizeCsvCell('@HYPERLINK("http://evil")'), '"\'@HYPERLINK(""http://evil"")"')
  assert.equal(sanitizeCsvCell('  =1+1'), '"\'  =1+1"')
  assert.equal(sanitizeCsvCell('Road Maintenance'), '"Road Maintenance"')
})

// ============================================================================
// 6. Request Schema Validation (Zod v4 Compatibility)
// ============================================================================
test('Zod schemas enforce password strength, valid coordinates, and strip unauthorized fields', () => {
  assert.equal(
    registerSchema.safeParse({
      body: { name: 'Asha', email: 'asha@example.com', password: 'short' },
    }).success,
    false
  )
  assert.equal(
    registerSchema.safeParse({
      body: { name: 'Asha Rao', email: 'asha@example.com', password: 'StrongPassword123!' },
    }).success,
    true
  )

  const complaintParsed = createComplaintSchema.safeParse({
    body: {
      title: 'Broken street lamp',
      category: 'Electrical',
      description: 'Street lamp outside the park has not worked for 3 nights.',
      address: 'MG Road, Sector 4',
      lat: '12.9716',
      lng: '77.5946',
      priority: 'HIGH', // citizen-supplied priority must be stripped
    },
  })
  assert.equal(complaintParsed.success, true)
  assert.equal('priority' in complaintParsed.data.body, false)

  assert.equal(
    verifyComplaintSchema.safeParse({
      params: { id: '550e8400-e29b-41d4-a716-446655440000' },
      body: { approved: true, verificationNotes: 'Verified with after-work evidence' },
    }).success,
    true
  )

  assert.equal(
    resolutionSubmissionSchema.safeParse({
      body: { description: 'Done' },
    }).success,
    false
  )

  assert.equal(
    assignmentCreateSchema.safeParse({
      body: { complaintId: 'bad-id', officerId: '550e8400-e29b-41d4-a716-446655440000' },
    }).success,
    false
  )
})

// ============================================================================
// 7. Live Express HTTP Security Smoke Tests (No Mocked Auth/DB)
// ============================================================================
function startTestServer() {
  return new Promise((resolve) => {
    const server = http.createServer(app)
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address()
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` })
    })
  })
}

test('HTTP security smoke tests against Express app', async () => {
  const { server, baseUrl } = await startTestServer()
  try {
    // Health endpoint works cleanly without DB
    const healthRes = await fetch(`${baseUrl}/api/health`)
    assert.equal(healthRes.status, 200)
    const healthJson = await healthRes.json()
    assert.equal(healthJson.status, 'ok')
    assert.equal(healthRes.headers.get('x-content-type-options'), 'nosniff')

    // Protected route rejects unauthenticated caller
    const unauthRes = await fetch(`${baseUrl}/api/complaints/my`)
    assert.equal(unauthRes.status, 401)

    // Admin route rejects unauthenticated caller
    const adminRes = await fetch(`${baseUrl}/api/admin/dashboard-stats`)
    assert.equal(adminRes.status, 401)

    // Path traversal blocked at media route (encoded slash & dots)
    const traversalRes = await fetch(`${baseUrl}/uploads/..%2Fpackage.json`)
    assert.equal(traversalRes.status, 400)

    // Unsupported extension blocked at media route
    const badExtRes = await fetch(`${baseUrl}/uploads/malicious.svg`)
    assert.equal(badExtRes.status, 400)

    // Unconfigured DB returns honest 503 rather than fake data or crashing
    if (!process.env.DATABASE_URL) {
      const pubRes = await fetch(`${baseUrl}/api/public/overview`)
      assert.equal(pubRes.status, 503)

      const mediaRes = await fetch(`${baseUrl}/uploads/evidence.png`)
      assert.equal(mediaRes.status, 503)
    }

    // Login validation catches empty password with 400
    const badLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: 'user@example.com', password: '' }),
    })
    assert.equal(badLoginRes.status, 400)
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
})
