import { loadSnapshot } from './connection.js'
import { applyEvent, applySnapshot } from './state.js'
import { DEFAULT_CHOICE_ID } from './utils/index.js'
import { toTimerBody } from './utils/toTimerBody.js'

export const MAX_FLASHES = 20

/** @type {WeakMap<object, Set<Promise<unknown>>>} */
const inFlight = new WeakMap()

/**
 * How each action uses the API. An action that depends on the live state calls `readState` first.
 *
 * @type {Record<string, (context: ActionContext) => Promise<{ message: string }>>}
 */
const handlers = {
  // Transport
  start: ({ control }) => control('start'),
  stop: ({ control }) => control('pause'),
  // Two presses in the same 50 ms can reach the API as one
  start_or_stop: async ({ control, waitForEarlier }) => {
    await waitForEarlier()
    return await control('toggle-playback')
  },
  reset: ({ control, options }) => control('reset', { autostart: Boolean(options.autostart) }),
  next: ({ control, options }) => control('next', { autostart: Boolean(options.autostart) }),
  previous: ({ control, options }) => control('previous', { autostart: Boolean(options.autostart) }),
  add_time: ({ control, options }) => control('adjust-duration', { delta_ms: parseAmount(options.amount) }),
  subtract_time: ({ control, options }) => control('adjust-duration', { delta_ms: -parseAmount(options.amount) }),
  jump: ({ control, options }) => control('jump-playhead', { delta_ms: Number(options.milliseconds) }),

  // Viewer
  start_flashing: ({ control, options }) => control('flash', { state: 'on', count: Math.min(Number(options.count) || 3, MAX_FLASHES) }),
  stop_flashing: ({ control }) => control('flash', { state: 'off' }),
  enable_blackout: ({ control }) => control('blackout', { state: 'on' }),
  disable_blackout: ({ control }) => control('blackout', { state: 'off' }),
  toggle_blackout: ({ control }) => control('blackout', { state: 'toggle' }),
  enable_on_air: ({ control }) => control('on-air', { state: 'on' }),
  disable_on_air: ({ control }) => control('on-air', { state: 'off' }),
  toggle_on_air: ({ control }) => control('on-air', { state: 'toggle' }),
  enable_focus: (context) => setFullscreen(context, () => true),
  disable_focus: (context) => setFullscreen(context, () => false),
  toggle_focus: (context) => setFullscreen(context, (isFullscreen) => !isFullscreen),

  // Timer
  start_timer: async ({ control, options }) => await control('start', toTimerTarget(options)),
  reset_timer: async ({ control, options }) => await control('reset', toTimerTarget(options)),
  stop_timer: async ({ control, options, readState }) => {
    const timerId = await findTimerId(options, readState)
    const { status } = await readState()
    return status.active_timer?.id === timerId ? await control('pause') : { message: 'The timer does not run' }
  },
  start_or_stop_timer: async ({ control, options, readState }) => {
    const timerId = await findTimerId(options, readState)
    const { status } = await readState()
    if (status.playback.state !== 'running') return await control('start', { timer_id: timerId })
    return status.active_timer?.id === timerId ? await control('pause') : { message: 'A different timer runs' }
  },
  create_timer: async ({ api, options, readState }) => {
    const { room } = await readState()
    return await api.sendToRoom('POST', '/timers', toTimerBody(options, room))
  },
  update_timer: async ({ api, options, readState }) => {
    const timerId = await findTimerId(options, readState)
    const { room, timers } = await readState()
    const body = toTimerBody(options, { timezone: room.timezone, durationMs: timers.get(timerId)?.duration_ms ?? undefined })
    return await api.sendToRoom('PATCH', `/timers/${encodeURIComponent(timerId)}`, body)
  },

  // Message
  show_message: (context) => switchMessage(context, 'on'),
  show_or_hide_message: (context) => switchMessage(context, 'toggle'),
  hide_message: async ({ control, options, readState }) => {
    if (!hasTarget(options, 'message_id')) return await control('show-message', { state: 'off' })
    return await control('show-message', { state: 'off', message_id: await findMessageId(options, readState) })
  },
  create_message: ({ api, options }) => {
    const color = String(options.color ?? DEFAULT_CHOICE_ID)
    return api.sendToRoom('POST', '/messages', {
      text: options.text ?? '',
      ...(color !== String(DEFAULT_CHOICE_ID) && { color }),
      bold: Boolean(options.bold),
      uppercase: Boolean(options.uppercase),
    })
  },

  // Utility
  test_auth: async ({ api }) => {
    const { data, message } = await api.send('GET', `auth/probe?${new URLSearchParams({ room_id: api.roomId })}`)
    if (!data.allowed) throw new Error(`The API key has no access to the room ${api.roomId}`)
    return { message: `${message}. Permissions: ${data.permissions.join(', ')}` }
  },
  get_status: async ({ api, useStatus }) => useStatus(await api.sendToRoom('GET', '/status')),
  get_room: ({ api }) => api.sendToRoom('GET', ''),
}

/**
 * @param {ModuleInstance} instance
 * @param {string} actionId
 * @param {CompanionOptionValues} options
 * @returns {Promise<{ message: string }>}
 * @throws {Error} with a text for the user
 */
export async function runAction (instance, actionId, options) {
  const handler = handlers[actionId]
  if (!handler) throw new Error('Not a valid actionId')
  const { apiClient: api } = instance
  if (!api) throw new Error('API client not ready')

  const running = inFlight.get(instance) ?? new Set()
  inFlight.set(instance, running)
  const earlier = [...running]

  const waitForEarlier = () => Promise.allSettled(earlier)

  // The answer has the new status. So a second press on a toggle is right, also before the event comes.
  function useStatus (response) {
    if (instance.apiClient === api) applyEvent(instance, 'status', { status: response.data, server_time: response.meta.server_time })
    return response
  }

  const context = {
    options,
    api,
    useStatus,
    control: async (verb, body = {}) => useStatus(await api.sendToRoom('POST', `/action:${verb}`, body)),
    waitForEarlier,
    readState: async () => {
      await waitForEarlier()
      if (!instance.state.isConnected) {
        const [snapshot, status] = await Promise.all([loadSnapshot(api), api.sendToRoom('GET', '/status')])
        applySnapshot(instance, snapshot)
        useStatus(status)
      }
      return instance.state
    },
  }

  const action = handler(context)
  running.add(action)
  try {
    return await action
  } finally {
    running.delete(action)
  }
}

/**
 * @param {unknown} amount - for example `30s`, `5m` or `1h 30m`
 * @returns {number} ms
 * @throws {Error}
 */
export function parseAmount (amount) {
  const text = String(amount ?? '').trim()
  if (!/^[+-]?\s*(\d+\s*[hms]\s*)+$/.test(text)) throw new Error(`Invalid amount: "${text}". Use for example 30s, 5m or 1h.`)
  const unitMs = { h: 3_600_000, m: 60_000, s: 1000 }
  const ms = [...text.matchAll(/(\d+)\s*([hms])/g)].reduce((sum, [, number, unit]) => sum + Number(number) * unitMs[unit], 0)
  return text.startsWith('-') ? -ms : ms
}

const trimmed = (value) => String(value ?? '').trim()

function hasTarget (options, idKey) {
  return Boolean(trimmed(options[idKey]) || trimmed(options.index))
}

/** The ID wins over the number. */
function toTimerTarget (options) {
  if (!hasTarget(options, 'timer_id')) throw new Error('Set a timer index or a timer ID')
  const id = trimmed(options.timer_id)
  return id ? { timer_id: id } : { cue_number: trimmed(options.index) }
}

/** For the calls that take only an ID. */
async function findTimerId (options, readState) {
  const { timer_id: id, cue_number: number } = toTimerTarget(options)
  if (id) return id
  const { timers } = await readState()
  const timer = [...timers.values()].find(({ cue_number: cueNumber }) => cueNumber === number)
  if (!timer) throw new Error(`The room has no timer with the number ${number}`)
  return timer.id
}

/** Without a target: the message that shows now, else the first one. */
async function findMessageId (options, readState) {
  const id = trimmed(options.message_id)
  if (id) return id
  const number = trimmed(options.index)
  const { status, messages } = await readState()
  const [active] = status.active_messages
  if (!number && active) return active.id
  const message = [...messages.values()].find(({ index }) => index === Number(number || 1))
  if (!message) throw new Error(number ? `The room has no message with the number ${number}` : 'The room has no messages')
  return message.id
}

async function switchMessage ({ control, options, readState }, state) {
  return await control('show-message', { state, message_id: await findMessageId(options, readState), fullscreen: Boolean(options.focus) })
}

/** API v2 has no focus mode. It is the fullscreen option of the message that shows. */
async function setFullscreen ({ control, readState }, toNext) {
  const { status } = await readState()
  const [message] = status.active_messages
  if (!message) return { message: 'No message shows' }
  return await control('show-message', { state: 'on', message_id: message.id, fullscreen: toNext(message.fullscreen) })
}
