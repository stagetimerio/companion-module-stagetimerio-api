import { updateTimingState } from './state.js'
import { userAgent } from './userAgent.js'

const MIN_RETRY_MS = 1000
const MAX_RETRY_MS = 30_000
/** The API sends a heartbeat every 25 seconds */
const SILENCE_LIMIT_MS = 60_000
/** A new try gives the same answer: wrong key, no such room, or a server without API v2 */
const FINAL_HTTP_STATUS = [400, 401, 403, 404]
const FINAL_REASONS = ['replaced', 'auth_revoked', 'auth_expired', 'room_deleted']

/** @type {AbortController | null} */
let current = null

/** @returns {void} */
export function timingStreamStop () {
  current?.abort()
  current = null
}

/**
 * Over/under comes from API v2, as server-sent events. All other data comes from the v1 socket.
 *
 * @param {ModuleInstance} instance
 * @returns {void}
 */
export function timingStreamStart (instance) {
  timingStreamStop()
  current = new AbortController()
  run(instance, current.signal)
}

/**
 * @param {ModuleInstance} instance
 * @param {AbortSignal} signal
 * @returns {Promise<void>}
 */
async function run (instance, signal) {
  let failures = 0
  while (!signal.aborted) {
    try {
      await readStream(instance, signal, () => { failures = 0 })
    } catch (error) {
      if (signal.aborted) return
      // An old value looks correct, so an empty one is better
      updateTimingState.call(instance, null)
      if (error.isFinal) {
        instance.log('info', `No over/under: ${error.message}`)
        return
      }
      failures += 1
      instance.log('debug', `Over/under stream failed: ${error.message}`)
    }
    await wait(Math.min(MAX_RETRY_MS, MIN_RETRY_MS * 2 ** failures), signal)
  }
}

/**
 * Returns when the server ends the stream and a reconnect makes sense.
 *
 * @param {ModuleInstance} instance
 * @param {AbortSignal} signal
 * @param {() => void} onOpen
 * @returns {Promise<void>}
 */
async function readStream (instance, signal, onOpen) {
  const { apiUrl, apiKey } = instance.config
  const silence = new AbortController()
  let silenceTimer = setTimeout(() => silence.abort(new Error('No data from the server')), SILENCE_LIMIT_MS)

  try {
    const response = await fetch(timingStreamUrl(instance), {
      headers: { Authorization: `Bearer ${apiKey}`, 'User-Agent': userAgent },
      signal: AbortSignal.any([signal, silence.signal]),
    })
    const isStream = response.headers.get('content-type')?.startsWith('text/event-stream')
    if (!response.ok || !isStream) {
      await response.body?.cancel()
      throw streamError(`${new URL(apiUrl).host} answered ${response.status}`, response.ok || FINAL_HTTP_STATUS.includes(response.status))
    }
    onOpen()

    let buffer = ''
    for await (const chunk of response.body.pipeThrough(new TextDecoderStream())) {
      silenceTimer.refresh()
      buffer += chunk
      const blocks = buffer.split('\n\n')
      buffer = blocks.pop() ?? ''
      blocks.forEach((block) => handleEvent(instance, parseEvent(block)))
    }
  } finally {
    clearTimeout(silenceTimer)
  }
}

/**
 * @param {ModuleInstance} instance
 * @param {{ event: string, data: any } | null} message
 * @returns {void}
 */
function handleEvent (instance, message) {
  if (!message) return
  const { event, data } = message
  if (event === 'timing') {
    instance.log('debug', `Event: 'timing' ${JSON.stringify(data)}`)
    updateTimingState.call(instance, { ...data.timing, serverTimeDiff: Date.now() - data.server_time })
  }
  if (event === 'disconnect' && FINAL_REASONS.includes(data.reason)) throw streamError(data.reason, true)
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
 * The v2 address has the same host as the v1 address, on the web and in the desktop app. With a fixed
 * `client_id`, a reconnect replaces the old stream.
 *
 * @param {{ id: string, config: StagetimerConfig }} instance
 * @returns {string}
 */
export function timingStreamUrl ({ id, config }) {
  const query = new URLSearchParams({ events: 'timing', client_id: `companion-${id}`.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 64) })
  return `${config.apiUrl.replace(/\/v1\/$/, '/v2/')}rooms/${config.roomId}/events?${query}`
}

/**
 * @param {string} message
 * @param {boolean} isFinal
 * @returns {Error & { isFinal: boolean }}
 */
function streamError (message, isFinal) {
  return Object.assign(new Error(message), { isFinal })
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
