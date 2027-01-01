import { createView } from './view.js'
import { isLiveFreshStart } from './startSignal.js'
import { loadVariables } from './variables.js'

const TICK_MS = 250

/** @type {NodeJS.Timeout | null} */
let clockId = null

/**
 * The objects of API v2, as the API sends them. All that Companion sees comes from `createView`.
 *
 * @returns {State}
 */
export function createState () {
  return {
    isConnected: false,
    serverTimeDiff: 0,
    room: null,
    status: null,
    timers: new Map(),
    messages: new Map(),
    timing: null,
    isFlashing: false,
    lastStartedAt: null,
  }
}

/**
 * Time moves without an event, so the view is made four times a second.
 *
 * @param {ModuleInstance} instance
 * @returns {void}
 */
export function startClock (instance) {
  stopClock()
  render(instance)
  clockId = setInterval(() => render(instance), TICK_MS)
}

/** @returns {void} */
export function stopClock () {
  if (clockId !== null) clearInterval(clockId)
  clockId = null
}

/**
 * @param {ModuleInstance} instance
 * @param {boolean} isConnected
 * @returns {void}
 */
export function setConnected (instance, isConnected) {
  instance.state.isConnected = isConnected
  render(instance)
}

/**
 * @param {ModuleInstance} instance
 * @param {Snapshot} snapshot
 * @returns {void}
 */
export function applySnapshot ({ state }, { room, timers, messages }) {
  state.room = room
  state.timers = new Map(timers.map((timer) => [timer.id, timer]))
  state.messages = new Map(messages.map((message) => [message.id, message]))
}

/**
 * @param {ModuleInstance} instance
 * @param {string} event - name of the event in the stream
 * @param {any} data
 * @returns {void}
 */
export function applyEvent (instance, event, data) {
  const { state } = instance
  state.serverTimeDiff = Date.now() - data.server_time

  if (event === 'status') applyStatus(state, data.status, data.server_time)
  if (event === 'room' && data.room) state.room = data.room
  if (event === 'timer') applyChange(state.timers, data, data.timer)
  if (event === 'message') applyChange(state.messages, data, data.message)
  if (event === 'timing') state.timing = data.timing
  if (event === 'flash') applyFlash(instance, data.count)

  render(instance)
}

/**
 * @param {State} state
 * @param {Status} status
 * @param {number} serverTime
 * @returns {void}
 */
function applyStatus (state, status, serverTime) {
  state.status = status
  if (isLiveFreshStart(status.timeset, serverTime)) state.lastStartedAt = status.timeset.kickoff
}

function applyChange (items, { change, id }, item) {
  if (change === 'removed') items.delete(id)
  else items.set(id, item)
}

/**
 * @param {ModuleInstance} instance
 * @param {number} count - 0 = stop, -1 = until someone stops it
 * @returns {void}
 */
function applyFlash (instance, count) {
  const { state } = instance
  clearTimeout(instance.flashTimer)
  state.isFlashing = count !== 0
  if (count <= 0) return
  instance.flashTimer = setTimeout(() => {
    state.isFlashing = false
    render(instance)
  }, count * 1000)
}

/**
 * Sends only what changed since the last time.
 *
 * @param {ModuleInstance} instance
 * @returns {void}
 */
export function render (instance) {
  const previous = instance.view
  const view = createView(instance.state, Date.now(), instance.fieldSlugs)
  instance.view = view

  if (view.newSlugs.length) {
    view.newSlugs.forEach((slug) => instance.fieldSlugs.add(slug))
    loadVariables(instance)
  }

  const variables = Object.entries(view.variables).filter(([id, value]) => previous?.variables[id] !== value)
  if (variables.length) instance.setVariableValues(Object.fromEntries(variables))

  const feedbackIds = Object.keys(view.feedbacks).filter((id) => previous?.feedbacks[id] !== view.feedbacks[id])
  if (feedbackIds.length) instance.checkFeedbacks(...feedbackIds)
}
