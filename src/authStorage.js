const USER_KEY = 'civiccare_user'
const LEGACY_TOKEN_KEY = 'civiccare_token'
const LEGACY_REFRESH_KEY = 'civiccare_refresh_token'

// Keep access token strictly in module memory rather than localStorage
let inMemoryToken = null

function purgeLegacyTokens() {
  try {
    localStorage.removeItem(LEGACY_TOKEN_KEY)
    localStorage.removeItem(LEGACY_REFRESH_KEY)
  } catch {
    // ignore storage access issues
  }
}

purgeLegacyTokens()

export function getUser() {
  try {
    return JSON.parse(localStorage.getItem(USER_KEY)) || null
  } catch {
    return null
  }
}

export function setUser(user) {
  try {
    if (user) localStorage.setItem(USER_KEY, JSON.stringify(user))
    else localStorage.removeItem(USER_KEY)
  } catch {
    // ignore storage access issues
  }
}

export function removeUser() {
  try {
    localStorage.removeItem(USER_KEY)
  } catch {
    // ignore
  }
}

export function getToken() {
  return inMemoryToken
}

export function setToken(token) {
  inMemoryToken = token || null
  purgeLegacyTokens()
}

export function removeToken() {
  inMemoryToken = null
  purgeLegacyTokens()
}

// Refresh tokens are managed via HttpOnly cookies by the server.
// Keep no-op helpers for API compatibility with existing imports.
export function getRefreshToken() {
  return null
}

export function setRefreshToken() {
  purgeLegacyTokens()
}

export function clearAuth() {
  inMemoryToken = null
  removeUser()
  purgeLegacyTokens()
}
