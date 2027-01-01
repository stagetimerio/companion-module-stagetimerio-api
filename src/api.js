import { userAgent } from './userAgent.js'

/** Companion gives up on an action after 5 seconds */
const TIMEOUT_MS = 4900

/** A request that failed. The message is for people. */
export class ApiError extends Error {

  /**
   * @param {string} message
   * @param {{ status?: number, code?: string, retryAfterMs?: number }} [details]
   */
  constructor (message, { status, code, retryAfterMs } = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.retryAfterMs = retryAfterMs
  }
}

/** Client for the HTTP endpoints of the Stagetimer.io API v2 */
export class ApiClient {

  /** @param {StagetimerConfig} config */
  constructor ({ apiUrl, apiKey, roomId }) {
    this.apiUrl = apiUrl
    this.apiKey = apiKey
    this.roomId = roomId
  }

  /** @returns {Record<string, string>} */
  get headers () {
    return { Authorization: `Bearer ${this.apiKey}`, 'User-Agent': userAgent }
  }

  /**
   * @param {'GET' | 'POST' | 'PATCH'} method
   * @param {string} path - below the API URL
   * @param {object} [body]
   * @returns {Promise<ApiResponse>}
   * @throws {ApiError}
   */
  async send (method, path, body) {
    const response = await this.#fetch(`${this.apiUrl}${path}`, {
      method,
      headers: { ...this.headers, ...(body && { 'Content-Type': 'application/json' }) },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    if (!response.ok) throw await readProblem(response)
    return await response.json()
  }

  /**
   * @param {'GET' | 'POST' | 'PATCH'} method
   * @param {string} path - below the room, for example `/timers`
   * @param {object} [body]
   * @returns {Promise<ApiResponse>}
   * @throws {ApiError}
   */
  sendToRoom (method, path, body) {
    return this.send(method, `rooms/${this.roomId}${path}`, body)
  }

  async #fetch (url, options) {
    try {
      return await fetch(url, options)
    } catch (error) {
      if (error.name === 'TimeoutError') throw new ApiError('Request took longer than 5s and timed out')
      throw new ApiError('There is a problem with the connection')
    }
  }
}

/**
 * @param {Response} response
 * @returns {Promise<ApiError>}
 */
export async function readProblem (response) {
  const { status } = response
  const retryAfterMs = Number(response.headers.get('retry-after')) * 1000 || undefined
  const problem = await response.json().catch(() => null)
  if (problem?.code) return new ApiError(problem.detail ?? problem.title, { status, code: problem.code, retryAfterMs })
  const host = new URL(response.url).host
  return new ApiError(status === 404 ? `${host} has no API v2. Check the API URL` : `${host} answered ${status}`, { status, retryAfterMs })
}
