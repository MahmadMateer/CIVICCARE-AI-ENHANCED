import multer from 'multer'
import crypto from 'crypto'
import path from 'path'
import fs from 'fs'
import { AppError } from '../utils/appError.js'
import { detectImageTypeFromBuffer, removeFileSafe } from '../utils/security.js'

export const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || './uploads')
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true })
}

const ALLOWED_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
const MAX_SIZE = parseInt(process.env.MAX_FILE_SIZE, 10) || 10 * 1024 * 1024

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, UPLOAD_DIR)
  },
  filename: (req, file, cb) => {
    // Never derive stored filename/extension from untrusted originalname
    const safeId = crypto.randomBytes(16).toString('hex')
    cb(null, `civiccare-${Date.now()}-${safeId}.tmp`)
  },
})

const fileFilter = (req, file, cb) => {
  if (ALLOWED_MIMES.has(file.mimetype)) {
    cb(null, true)
  } else {
    cb(new AppError('Only image files (JPEG, PNG, WEBP, GIF) are allowed.', 400), false)
  }
}

export const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: MAX_SIZE,
    files: 6,
  },
})

function collectRequestFiles(req) {
  const files = []
  if (req.file) files.push(req.file)
  if (Array.isArray(req.files)) {
    files.push(...req.files)
  } else if (req.files && typeof req.files === 'object') {
    for (const value of Object.values(req.files)) {
      if (Array.isArray(value)) files.push(...value)
    }
  }
  return files
}

export function cleanupRequestFiles(req) {
  for (const file of collectRequestFiles(req)) {
    removeFileSafe(file.path)
  }
}

/**
 * Reads magic bytes from each uploaded file, verifies it is a genuine image,
 * and renames it to a safe extension determined strictly by binary content.
 */
export function verifyUploadedImages(req, res, next) {
  const files = collectRequestFiles(req)
  if (!files.length) return next()

  try {
    for (const file of files) {
      const fd = fs.openSync(file.path, 'r')
      const header = Buffer.alloc(16)
      const bytesRead = fs.readSync(fd, header, 0, 16, 0)
      fs.closeSync(fd)

      const detected = detectImageTypeFromBuffer(header.subarray(0, bytesRead))
      if (!detected) {
        cleanupRequestFiles(req)
        return next(new AppError('Uploaded file content is not a valid image (JPEG, PNG, WEBP, or GIF).', 400))
      }

      const finalName = path.basename(file.filename, path.extname(file.filename)) + detected.ext
      const finalPath = path.resolve(UPLOAD_DIR, finalName)
      if (!finalPath.startsWith(UPLOAD_DIR + path.sep)) {
        cleanupRequestFiles(req)
        return next(new AppError('Invalid upload path.', 400))
      }

      fs.renameSync(file.path, finalPath)
      file.filename = finalName
      file.path = finalPath
      file.mimetype = detected.mime
    }
    return next()
  } catch {
    cleanupRequestFiles(req)
    return next(new AppError('Failed to verify uploaded image file.', 400))
  }
}

export const handleUploadError = (err, req, res, next) => {
  cleanupRequestFiles(req)
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return next(new AppError(`File size exceeds the ${Math.round(MAX_SIZE / (1024 * 1024))} MB limit.`, 400))
    }
    return next(new AppError(err.message, 400))
  }
  next(err)
}
