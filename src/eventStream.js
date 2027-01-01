import { ApiError, readProblem } from './api.js'

const MIN_RETRY_MS = 1000
const MAX_RETRY_MS = 30_000
/** The same answer comes again until a person changes something: wrong key, no such room, no API v2 */
const REFUSED_RETRY_MS = 60_000
/** The API sends a heartbeat every 25 seconds */
const SILENCE_LIMIT_MS = 60_000
/** The server ends the stream on purpose, and a new one works at once */
const PLANNED_REASONS = ['lifetime', 'server_restart']

/**
 * Keeps a stream of server-sent events open. It never gives up: a show must come back by itself.
 *
 * @param {object} options
 * @param {string} options.url
 * @param {Record<string, string>} options.headers
 * @param {(event: string, data: any, fail: (error: Error) => void) => void} options.onEvent - `fail` ends this stream, and a new one opens
 * @param {(error: ApiError) => void} options.onDown - after each failure, not after a planned end
 * @returns {() => void} stops the stream
 */
export function openEventStream ({ url, headers, onEvent, onDown }) {
  const stopper = new AbortController()
  const { signal } = stopper

  async function run () {
    let failures = 0
    while (!signal.aborted) {
      let error = null
      try {
        await readStream({ url, headers, signal, onEvent: (event, data, fail) => {
          if (event === 'heartbeat') failures = 0
          onEvent(event, data, fail)
        } })
      } catch (reason) {
        if (signal.aborted) return
        error = reason instanceof ApiError ? reason : new ApiError('There is a problem with the connection')
        failures += 1
        onDown(error)
      }
      await wait(retryDelay(error, failures), signal)
    }
  }

  run()
  return () => stopper.abort()
}

/**
 * @param {ApiError | null} error - null after a planned end
 * @param {number} failures - in a row
 * @returns {number} ms, with a random part, so all clients do not come back at the same time
 */
export function retryDelay (error, failures) {
  if (error?.retryAfterMs) return error.retryAfterMs
  const isRefused = error?.status >= 400 && error.status < 500 && error.status !== 429
  if (isRefused) return REFUSED_RETRY_MS
  const limit = error ? Math.min(MAX_RETRY_MS, MIN_RETRY_MS * 2 ** failures) : MIN_RETRY_MS
  return limit / 2 + Math.random() * limit / 2
}

/**
 * Returns after a planned end, and throws after each other end.
 *
 * @param {object} options
 * @returns {Promise<void>}
 * @throws {ApiError}
 */
async function readStream ({ url, headers, signal, onEvent }) {
  const breaker = new AbortController()
  const fail = (error) => breaker.abort(error)
  const silenceTimer = setTimeout(() => fail(new ApiError('The server went silent')), SILENCE_LIMIT_MS)

  try {
    const response = await fetch(url, { headers, signal: AbortSignal.any([signal, breaker.signal]) })
    if (!response.ok) throw await readProblem(response)
    if (!response.headers.get('content-type')?.startsWith('text/event-stream')) {
      await response.body?.cancel()
      throw new ApiError(`${new URL(url).host} has no API v2. Check the API URL`, { status: 404 })
    }

    let buffer = ''
    for await (const chunk of response.body.pipeThrough(new TextDecoderStream())) {
      silenceTimer.refresh()
      buffer += chunk
      const blocks = buffer.split('\n\n')
      buffer = blocks.pop() ?? ''
      for (const block of blocks) {
        const message = parseEvent(block)
        if (!message) continue
        if (message.event === 'disconnect') {
          if (PLANNED_REASONS.includes(message.data.reason)) return
          throw new ApiError(`Stagetimer ended the connection: ${message.data.reason}`)
        }
        onEvent(message.event, message.data, fail)
      }
    }
    throw new ApiError('The connection broke')
  } finally {
    clearTimeout(silenceTimer)
  }
}

/**
 * @param {string} block
 * @returns {{ event: string, data: any } | null}
 */
export function parseEvent (block) {
  const event = block.match(/^event: (.+)$/m)?.[1]
  const data = block.match(/^data: (.+)$/m)?.[1]
  return event && data ? { event, data: JSON.parse(data) } : null
}

/**
 * @param {number} ms
 * @param {AbortSignal} signal
 * @returns {Promise<void>}
 */
function wait (ms, signal) {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms)
    signal.addEventListener('abort', () => {
      clearTimeout(timer)
      resolve()
    }, { once: true })
  })
}
