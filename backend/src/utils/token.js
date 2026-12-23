import crypto from 'crypto'
import jwt from 'jsonwebtoken'

const FALLBACK_ACCESS_SECRET = crypto.randomBytes(32).toString('hex')
const FALLBACK_REFRESH_SECRET = crypto.randomBytes(32).toString('hex')

function getAccessSecret() {
  return process.env.JWT_SECRET || FALLBACK_ACCESS_SECRET
}

function getRefreshSecret() {
  return process.env.JWT_REFRESH_SECRET || FALLBACK_REFRESH_SECRET
}

export function generateAccessToken(payload) {
  return jwt.sign(payload, getAccessSecret(), {
    expiresIn: process.env.JWT_EXPIRES_IN || '15m',
  })
}

export function generateRefreshToken(payload) {
  return jwt.sign(payload, getRefreshSecret(), {
    expiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  })
}

export function verifyAccessToken(token) {
  return jwt.verify(token, getAccessSecret())
}

export function verifyRefreshToken(token) {
  return jwt.verify(token, getRefreshSecret())
}

export function decodeToken(token) {
  return jwt.decode(token)
}
