import {
  getToken as getStoredToken,
  setToken as setStoredToken,
  setUser,
  clearAuth,
} from './authStorage.js'

export const API_BASE = (import.meta.env.VITE_API_URL || '/api').replace(/\/+$/, '')
export const API_ORIGIN = API_BASE.startsWith('http') ? API_BASE.replace(/\/api$/, '') : ''

export function resolveUploadUrl(url) {
  if (!url) return ''
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:') || url.startsWith('blob:')) {
    return url
  }
  const normalized = url.startsWith('/') ? url : `/${url}`
  return API_ORIGIN ? `${API_ORIGIN}${normalized}` : normalized
}

export function setToken(token) {
  setStoredToken(token)
}

export function getToken() {
  return getStoredToken()
}

let refreshPromise = null

export async function tryRefreshToken() {
  if (!refreshPromise) {
    refreshPromise = fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'CIVICCARE',
      },
      body: JSON.stringify({}),
    })
      .then(async (res) => {
        if (!res.ok) return false
        const data = await res.json().catch(() => null)
        if (data?.data?.accessToken) {
          setStoredToken(data.data.accessToken)
          if (data.data.user) setUser(data.data.user)
          return true
        }
        return false
      })
      .catch(() => false)
      .finally(() => {
        refreshPromise = null
      })
  }
  return refreshPromise
}

export async function hydrateSession() {
  const existing = getStoredToken()
  if (existing) return true
  const refreshed = await tryRefreshToken()
  if (!refreshed) {
    clearAuth()
  }
  return refreshed
}

async function request(endpoint, options = {}, retried = false) {
  const url = endpoint.startsWith('http') ? endpoint : `${API_BASE}${endpoint}`
  const headers = {
    'X-Requested-With': 'CIVICCARE',
    ...(options.headers || {}),
  }

  const token = getStoredToken()
  if (token) {
    headers.Authorization = `Bearer ${token}`
  }

  if (options.body && !(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json'
  }

  const res = await fetch(url, {
    ...options,
    credentials: 'include',
    headers,
  })
  const data = res.status === 204 ? null : await res.json().catch(() => null)

  if (
    res.status === 401 &&
    !retried &&
    !endpoint.startsWith('/auth/login') &&
    !endpoint.startsWith('/auth/refresh') &&
    !endpoint.startsWith('/auth/register')
  ) {
    const refreshed = await tryRefreshToken()
    if (refreshed) {
      return request(endpoint, options, true)
    }
    clearAuth()
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('civiccare:unauthorized'))
    }
  }

  if (!res.ok) {
    const err = new Error((data && data.message) || `Request failed (${res.status})`)
    err.status = res.status
    err.data = data
    throw err
  }

  return data
}

export const api = {
  get: (endpoint, options = {}) => request(endpoint, { ...options, method: 'GET' }),
  post: (endpoint, body, options = {}) =>
    request(endpoint, {
      ...options,
      method: 'POST',
      body: body instanceof FormData ? body : JSON.stringify(body),
    }),
  put: (endpoint, body, options = {}) =>
    request(endpoint, {
      ...options,
      method: 'PUT',
      body: body instanceof FormData ? body : JSON.stringify(body),
    }),
  patch: (endpoint, body, options = {}) =>
    request(endpoint, {
      ...options,
      method: 'PATCH',
      body: body instanceof FormData ? body : JSON.stringify(body),
    }),
  delete: (endpoint, body, options = {}) =>
    request(endpoint, {
      ...options,
      method: 'DELETE',
      ...(body ? { body: JSON.stringify(body) } : {}),
    }),
  postForm: (endpoint, formData, options = {}) =>
    request(endpoint, { ...options, method: 'POST', body: formData }),
}

export default api
