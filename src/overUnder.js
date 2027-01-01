import { millisecondsToDhms } from './timeutils/index.js'

/**
 * Enum of the over/under states, as the API sends them
 *
 * @readonly
 * @enum {string}
 */
export const overUnderStates = {
  over: 'over',
  on_time: 'on_time',
  under: 'under',
}

/**
 * Over/under at one instant. The API sends a timing only when this calculation would become wrong.
 *
 * @param {RoomTiming | null} timing
 * @param {number} now - server time in ms
 * @returns {{ ms: number, state: overUnderStates, expectedEnd: number } | null} null before the first start
 */
export function computeOverUnder (timing, now) {
  if (!timing || timing.over_under_ms === null || timing.expected_end === null || timing.planned_end === null) return null

  const slip = timing.slips_from === null ? 0 : Math.max(0, now - timing.slips_from)
  const expectedEnd = timing.expected_end + slip
  // Stagetimer cuts a time of day to full seconds, so the difference must do that too
  const ms = (Math.floor(expectedEnd / 1000) - Math.floor(timing.planned_end / 1000)) * 1000

  let state = overUnderStates.on_time
  if (ms >= timing.tolerance_ms) state = overUnderStates.over
  if (ms <= -timing.tolerance_ms) state = overUnderStates.under
  return { ms, state, expectedEnd }
}

/**
 * The same words as in the Stagetimer controller, for example `OVER 1m 30s`.
 *
 * @param {number} ms
 * @returns {string}
 */
export function formatOverUnder (ms) {
  if (Math.abs(ms) <= 1000) return 'ON TIME'
  return `${ms > 0 ? 'OVER' : 'UNDER'} ${formatAmount(Math.abs(ms))}`
}

/**
 * The two biggest units that are not zero.
 *
 * @param {number} ms
 * @returns {string}
 */
function formatAmount (ms) {
  const { days, hours, minutes, seconds } = millisecondsToDhms(ms)
  const units = [[days, 'd'], [hours, 'h'], [minutes, 'm'], [seconds, 's']]
  return units.filter(([amount]) => amount).slice(0, 2).map(([amount, unit]) => `${amount}${unit}`).join(' ')
}
