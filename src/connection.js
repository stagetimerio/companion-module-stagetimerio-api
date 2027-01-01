import { randomUUID } from 'node:crypto'
import { InstanceStatus } from '@companion-module/base'
import { openEventStream } from './eventStream.js'
import { applyEvent, applySnapshot, setConnected } from './state.js'

const EVENTS = 'room:fat,timer:fat,message:fat,timing,flash'
/**
 * With a fixed ID, a reconnect replaces the old stream. It is new for each process: a backup Companion
 * with a copy of the configuration would otherwise end the stream of the main one.
 */
const CLIENT_ID = `companion-${randomUUID().slice(0, 8)}`

const STATUS_BY_HTTP = {
  401: InstanceStatus.AuthenticationFailure,
  403: InstanceStatus.AuthenticationFailure,
  404: InstanceStatus.BadConfig,
}

/** @type {(() => void) | null} */
let stop = null

/** @returns {void} */
export function connectionStop () {
  stop?.()
  stop = null
}

/**
 * All live data comes from one event stream. The stream starts with the status only, so the room, its
 * timers and its messages come from requests. Events that come before the answers wait.
 *
 * @param {ModuleInstance} instance
 * @returns {void}
 */
export function connectionStart (instance) {
  connectionStop()
  const { apiClient } = instance
  let waiting = null
  let lastError = ''
  let lastNotice = null

  instance.log('info', 'Connecting to Stagetimer.io...')
  instance.updateStatus(InstanceStatus.Connecting)

  async function load () {
    const mine = waiting = []
    const snapshot = await loadSnapshot(apiClient)
    if (waiting !== mine) return
    applySnapshot(instance, snapshot)
    mine.forEach(([event, data]) => applyEvent(instance, event, data))
    waiting = null
    lastError = ''
    setConnected(instance, true)
    instance.updateStatus(InstanceStatus.Ok)
    instance.log('info', 'Connected!')
  }

  const close = openEventStream({
    url: `${apiClient.apiUrl}rooms/${apiClient.roomId}/events?${new URLSearchParams({ events: EVENTS, client_id: CLIENT_ID })}`,
    headers: apiClient.headers,
    onEvent (event, data, fail) {
      if (event !== 'heartbeat') instance.log('debug', `Event: '${event}' ${JSON.stringify(data)}`)
      if (event === 'ready') {
        if (data.license_notice && data.license_notice !== lastNotice) instance.log('info', data.license_notice)
        lastNotice = data.license_notice
        load().catch(fail)
      } else if (waiting) {
        waiting.push([event, data])
      } else {
        applyEvent(instance, event, data)
      }
    },
    onDown (error) {
      waiting = null
      setConnected(instance, false)
      instance.updateStatus(STATUS_BY_HTTP[error.status] ?? InstanceStatus.ConnectionFailure, error.message)
      // One line for each new problem, not one for each try
      instance.log(error.message === lastError ? 'debug' : 'warn', `Not connected: ${error.message}`)
      lastError = error.message
    },
  })
  stop = () => {
    waiting = null
    close()
  }
}

/**
 * @param {import('./api.js').ApiClient} apiClient
 * @returns {Promise<Snapshot>}
 */
export async function loadSnapshot (apiClient) {
  const [room, rundown, messages] = await Promise.all([
    apiClient.sendToRoom('GET', ''),
    apiClient.sendToRoom('GET', '/rundown'),
    apiClient.sendToRoom('GET', '/messages'),
  ])
  return { room: room.data, timers: rundown.included.timers, messages: messages.data.items }
}
