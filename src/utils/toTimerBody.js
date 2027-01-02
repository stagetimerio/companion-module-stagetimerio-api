import { timerTypes } from '../config.js'
import { millisecondsToDhms } from '../timeutils/index.js'
import { DEFAULT_CHOICE_ID } from './createDropdownOptions.js'

/** Option id of the Update timer checkbox that clears empty text fields */
export const clearEmptyOptionId = 'clear_empty'

const TEXT_OPTIONS = ['name', 'speaker', 'notes']
const TIME_OPTIONS = ['start_time', 'finish_time']
const CHOICE_OPTIONS = ['appearance', 'type', 'trigger']
const DEFAULT_DURATION_MS = 600_000
const DEFAULT_LABEL_COLOR = '#808080'

/**
 * The body to create or to change a timer. An empty option is left out, so the timer keeps its value.
 * With `clear_empty`, an empty text or time clears it.
 *
 * @param {CompanionOptionValues} options
 * @param {{ timezone: string, durationMs?: number }} context - `durationMs` of the timer to change
 * @returns {Record<string, unknown>}
 * @throws {Error} when a value is not valid
 */
export function toTimerBody (options, { timezone, durationMs = DEFAULT_DURATION_MS }) {
  const clear = options[clearEmptyOptionId] === true
  const body = {}

  for (const key of TEXT_OPTIONS) {
    if (options[key] || (clear && options[key] === '')) body[key] = options[key]
  }
  for (const key of TIME_OPTIONS) {
    const time = toClockTime(options[key], timezone)
    if (time || (clear && options[key] === '')) body[key] = time
  }
  for (const key of CHOICE_OPTIONS) {
    if (options[key] && String(options[key]) !== String(DEFAULT_CHOICE_ID)) body[key] = options[key]
  }

  const duration = toDuration(options, durationMs)
  // The API refuses a length for a timer that ends at a clock time. API v1 ignored it, and old buttons have both.
  if (duration !== null && body.type !== timerTypes.FINISH_TIME) body.duration_ms = duration

  const yellow = toWholeNumber('wrap_up_yellow', options.wrap_up_yellow)
  const red = toWholeNumber('wrap_up_red', options.wrap_up_red)
  if (yellow !== null || red !== null) {
    body.wrap_up = { ...(yellow !== null && { yellow: { at_ms: yellow * 1000 } }), ...(red !== null && { red: { at_ms: red * 1000 } }) }
  }

  const labels = toLabels(options)
  if (labels.length) body.labels = labels

  return body
}

/**
 * @param {string} key - for the error
 * @param {unknown} value - text, or a number from a button of an old module version
 * @returns {number | null} null when empty
 * @throws {Error}
 */
export function toWholeNumber (key, value) {
  const text = String(value ?? '').trim()
  if (text === '') return null
  // Digits only: Number() alone would also take `0x10`, `1e3` or `-5`
  if (!/^\d+$/.test(text)) throw new Error(`Invalid ${key}: "${text}". Use a whole number of 0 or more.`)
  return Number(text)
}

/**
 * The API has one duration. The part that a button leaves out comes from the timer.
 *
 * @param {CompanionOptionValues} options
 * @param {number} durationMs
 * @returns {number | null} null when no part is set
 */
function toDuration (options, durationMs) {
  const parts = ['hours', 'minutes', 'seconds'].map((key) => toWholeNumber(key, options[key]))
  if (parts.every((part) => part === null)) return null
  const { days, hours, minutes, seconds } = millisecondsToDhms(durationMs)
  const [h, m, s] = [hours + days * 24, minutes, seconds].map((current, i) => parts[i] ?? current)
  return (h * 3600 + m * 60 + s) * 1000
}

/**
 * @param {unknown} value - a clock time, or the date with time that older module versions needed
 * @param {string} timezone - of the room
 * @returns {string | null} `HH:mm:ss`, null when empty
 * @throws {Error}
 */
export function toClockTime (value, timezone) {
  const text = String(value ?? '').trim()
  if (!text) return null
  const clock = text.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/)
  if (clock) return [clock[1].padStart(2, '0'), clock[2], clock[3] ?? '00'].join(':')
  const date = new Date(text)
  if (!/^\d{4}-\d{2}-\d{2}T/.test(text) || Number.isNaN(date.getTime())) throw new Error(`Invalid time: "${text}". Use a clock time such as 09:30.`)
  return date.toLocaleTimeString('en-GB', { timeZone: timezone, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
}

function toLabels (options) {
  return [1, 2, 3].filter((i) => options[`label${i}_name`]).map((i) => ({
    name: options[`label${i}_name`],
    color: toLongHex(options[`label${i}_color`]) || DEFAULT_LABEL_COLOR,
  }))
}

/** `#f00` becomes `#ff0000`, which the API needs */
function toLongHex (color) {
  return String(color ?? '').trim().replace(/^#([0-9a-f])([0-9a-f])([0-9a-f])$/i, '#$1$1$2$2$3$3')
}
