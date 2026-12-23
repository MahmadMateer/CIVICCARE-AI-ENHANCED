import { AppError } from '../utils/appError.js'

export function validate(schema) {
  return (req, res, next) => {
    const isWrapped = Boolean(schema?.shape?.body || schema?.shape?.query || schema?.shape?.params)
    const target = isWrapped
      ? { body: req.body, query: req.query, params: req.params }
      : req.body

    const result = schema.safeParse(target)
    if (!result.success) {
      const issueList = result.error?.issues || result.error?.errors || []
      const messages = issueList
        .map((e) => {
          const cleanPath = (e.path || []).filter((p) => p !== 'body' && p !== 'query' && p !== 'params')
          return cleanPath.length ? `${cleanPath.join('.')}: ${e.message}` : e.message
        })
        .join(', ')
      return next(new AppError(`Validation error: ${messages || 'Invalid request data'}`, 400))
    }

    if (isWrapped) {
      if (result.data.body !== undefined) req.body = result.data.body
      if (result.data.params !== undefined) req.params = result.data.params
      if (result.data.query !== undefined) req.validatedQuery = result.data.query
    } else {
      req.body = result.data
    }

    next()
  }
}
