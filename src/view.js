import { timerAppearances, timerAppearancesLabels } from './config.js'
import { buildFieldValues, formatFieldsJson } from './fieldVariables.js'
import { feedbackType } from './feedbackTypes.js'
import { computeOverUnder, formatOverUnder } from './overUnder.js'
import { formatTimezone, formatTimeOfDay, millisecondsToDhms } from './timeutils/index.js'
import { computeClock } from './utils/computeClock.js'
import { dhmsToFormatted } from './utils/dhmsToFormatted.js'
import { formatTimeDisplay } from './utils/formatTimeDisplay.js'
import { formatTod } from './utils/formatTod.js'
import { variableType } from './variables.js'

/**
 * Enum of the phases a timer can be in
 *
 * @readonly
 * @enum {string}
 */
export const timerPhases = {
  default: 'default',
  yellow: 'yellow',
  red: 'red',
  zero: 'zero',
  negative: 'negative',
}

/**
 * @param {number} remainingMs
 * @param {Pick<LiveTimer, 'wrap_up'> | null} timer
 * @returns {timerPhases}
 */
export function getTimerPhase (remainingMs, timer) {
  if (remainingMs < 0) return timerPhases.negative
  if (remainingMs <= 0) return timerPhases.zero
  if (remainingMs <= (timer?.wrap_up.red.at_ms ?? 0)) return timerPhases.red
  if (remainingMs <= (timer?.wrap_up.yellow.at_ms ?? 0)) return timerPhases.yellow
  return timerPhases.default
}

/**
 * All variables and feedback values at one instant. A pure function, so nothing can be out of date.
 *
 * @param {State} state
 * @param {number} localNow - clock of this computer
 * @param {Set<string>} [knownSlugs] - of the field variables
 * @returns {View}
 */
export function createView (state, localNow, knownSlugs = new Set()) {
  const { status, room } = state
  const now = localNow - state.serverTimeDiff
  const clockFormat = { timezone: room?.timezone ?? 'UTC', todFormat: room?.settings.tod_format ?? 'AUTO' }
  const overtimePrefix = room?.settings.overtime_prefix ?? '+'

  // The status has the display values of a timer. Notes, labels, fields and start time are only in the full one.
  const findFull = (timer) => timer && (state.timers.get(timer.id) ?? timer)
  const current = findFull(status?.active_timer) ?? null
  const next = findFull(status?.next_timer) ?? null

  const clock = computeClock(status?.playback, now)
  const remaining = dhmsToFormatted(millisecondsToDhms(clock.remainingMs), overtimePrefix)
  const display = formatTimeDisplay(clock.shown, {
    ...clockFormat,
    appearance: current?.appearance ?? timerAppearances.COUNTDOWN,
    overtimePrefix,
    overtimeBehavior: room?.settings.behavior,
    now: new Date(localNow),
  })

  const isRunning = status?.playback.state === 'running'
  const phase = getTimerPhase(clock.remainingMs, current)
  const message = status?.active_messages[0] ?? null
  const overUnder = computeOverUnder(state.timing, now)
  const formatEnd = (end) => end ? formatTod(new Date(end), clockFormat) : ''
  const fields = buildFieldValues(knownSlugs, current?.fields, next?.fields)

  return {
    newSlugs: fields.newSlugs,
    variables: {
      [variableType.connected]: state.isConnected,
      [variableType.roomId]: status?.room_id ?? '',
      [variableType.roomName]: room?.name ?? '',
      [variableType.roomTimezone]: room ? formatTimezone(room.timezone, 'abbr') : '',
      [variableType.timeOfDay]: formatTod(new Date(localNow), clockFormat),

      [variableType.timeDisplay]: display.display,
      [variableType.timeDisplayHours]: display.displayHours,
      [variableType.timeDisplayMinutes]: display.displayMinutes,
      [variableType.timeDisplaySeconds]: display.displaySeconds,
      [variableType.currentTimerRemaining]: remaining.human,
      [variableType.currentTimerRemainingAsMs]: clock.remainingMs,
      [variableType.currentTimerRemainingHours]: remaining.hhh,
      [variableType.currentTimerRemainingMinutes]: remaining.mm,
      [variableType.currentTimerRemainingSeconds]: remaining.ss,
      [variableType.running]: isRunning,
      [variableType.lastStartedAt]: state.lastStartedAt ?? '',

      [variableType.overUnder]: overUnder ? formatOverUnder(overUnder.ms) : '',
      [variableType.overUnderAsMs]: overUnder?.ms ?? '',
      [variableType.overUnderState]: overUnder?.state ?? '',
      [variableType.plannedEnd]: formatEnd(state.timing?.planned_end),
      [variableType.expectedEnd]: formatEnd(overUnder?.expectedEnd ?? state.timing?.expected_end),

      ...timerVariables('currentTimer', current, clockFormat.todFormat),
      ...timerVariables('nextTimer', next, clockFormat.todFormat),
      ...fields.values,

      [variableType.currentMessageId]: message?.id ?? '',
      [variableType.currentMessageText]: message?.text ?? '',
      [variableType.currentMessageColor]: message?.color ?? '',
    },
    feedbacks: {
      [feedbackType.isConnected]: state.isConnected,
      [feedbackType.isRunning]: isRunning,
      [feedbackType.isStopped]: !isRunning,
      [feedbackType.isOnTime]: isRunning && phase === timerPhases.default,
      [feedbackType.isOverTime]: phase === timerPhases.negative || phase === timerPhases.zero,
      [feedbackType.isWarningYellow]: phase === timerPhases.yellow,
      [feedbackType.isWarningRed]: phase === timerPhases.red,
      [feedbackType.isFlashing]: state.isFlashing,
      [feedbackType.blackoutEnabled]: Boolean(status?.blackout),
      [feedbackType.onAirEnabled]: Boolean(status?.on_air),
      [feedbackType.messageIsShowing]: Boolean(message),
      [feedbackType.focusEnabled]: Boolean(message?.fullscreen),
      [feedbackType.overUnder]: overUnder?.state ?? null,
      // Changes with each of the two colors. The feedback itself reads the variables.
      [feedbackType.groupColor]: `${current?.group?.color} ${next?.group?.color}`,
    },
  }
}

/**
 * @param {'currentTimer' | 'nextTimer'} prefix
 * @param {Timer | null} timer
 * @param {string} todFormat
 * @returns {Record<string, string | number>}
 */
function timerVariables (prefix, timer, todFormat) {
  const labels = timer?.labels ?? []
  const duration = timer?.duration_ms != null ? dhmsToFormatted(millisecondsToDhms(timer.duration_ms)).human : ''
  // The API sends the clock time of the room, so no timezone is needed
  const start = timer?.start_time ? new Date(`1970-01-01T${timer.start_time}Z`) : null
  const timezone = 'UTC'

  return {
    [`${prefix}Id`]: timer?.id ?? '',
    [`${prefix}Name`]: timer?.name ?? '',
    [`${prefix}Index`]: timer?.cue_number ?? '',
    [`${prefix}Group`]: timer?.group?.title ?? '',
    [`${prefix}GroupId`]: timer?.group?.id ?? '',
    [`${prefix}GroupColor`]: timer?.group?.color ?? '',
    [`${prefix}Speaker`]: timer?.speaker ?? '',
    [`${prefix}Notes`]: timer?.notes ?? '',
    [`${prefix}Appearance`]: timerAppearancesLabels[timer?.appearance] ?? '',
    [`${prefix}StartTime`]: start ? formatTod(start, { timezone, todFormat }) : '',
    [`${prefix}StartTime12h`]: start ? formatTimeOfDay(start, { timezone, format: '12h' }) : '',
    [`${prefix}StartTime24h`]: start ? formatTimeOfDay(start, { timezone, format: '24h' }) : '',
    [`${prefix}Duration`]: duration,
    [`${prefix}DurationAsMs`]: timer?.duration_ms ?? '',
    [`${prefix}Labels`]: labels.map(({ name }) => name).join(', '),
    [`${prefix}Label1`]: labels[0]?.name ?? '',
    [`${prefix}Label2`]: labels[1]?.name ?? '',
    [`${prefix}Label3`]: labels[2]?.name ?? '',
    [`${prefix}Fields`]: formatFieldsJson(timer?.fields),
  }
}
