import { millisecondsToDhms, dhmsToDigits } from '../timeutils/index.js'
import { timerAppearances } from '../config.js'
import { formatTod } from './formatTod.js'

function floor50 (num) {
  return Math.floor(num / 50) * 50
}

/**
 * The time as a Stagetimer output shows it.
 *
 * @param {{ totalMs: number, remainingMs: number }} clock - `shown` of `computeClock`
 * @param {object} [options]
 * @param {string} [options.appearance]
 * @param {string} [options.timezone='UTC']
 * @param {string} [options.todFormat='AUTO']
 * @param {string} [options.overtimePrefix='+']
 * @param {string} [options.overtimeBehavior='continue'] - `continue`, `stop` (hold at zero) or `hide`
 * @param {Date} [options.now] - for the time of day
 * @return {{ display: string, displayHours: string, displayMinutes: string, displaySeconds: string }}
 */
export function formatTimeDisplay (
  clock,
  {
    appearance = timerAppearances.COUNTDOWN,
    timezone = 'UTC',
    todFormat = 'AUTO',
    overtimePrefix = '+',
    overtimeBehavior = 'continue',
    now = new Date(),
  } = {},
) {
  const isOver = clock.remainingMs <= 0
  const hide = appearance === timerAppearances.HIDDEN || (isOver && overtimeBehavior === 'hide')
  const stop = isOver && overtimeBehavior === 'stop'
  let display = ''

  switch (appearance) {
    case timerAppearances.HIDDEN:
      break
    case timerAppearances.TOD:
      display = formatTod(now, { timezone, todFormat })
      break
    case timerAppearances.COUNTUP:
    case timerAppearances.COUNTUP_TOD: {
      if (hide) break
      const ms = stop ? clock.totalMs : floor50(clock.totalMs - clock.remainingMs)
      display = dhmsToDigits(millisecondsToDhms(ms, { ceil: false })).join('')
      break
    }
    case timerAppearances.COUNTDOWN:
    case timerAppearances.COUNTDOWN_TOD:
    default: {
      if (hide) break
      const ms = stop ? 0 : floor50(clock.remainingMs)
      display = dhmsToDigits(millisecondsToDhms(ms, { ceil: true }), { overtimePrefix }).join('')
      break
    }
  }

  if (!display) return { display, displayHours: '', displayMinutes: '', displaySeconds: '' }

  const sign = display.match(/^[+-]/)?.[0] || ''
  const [seconds, minutes, hours] = display.slice(sign.length).split(':').reverse()

  return {
    display,
    displayHours: sign + (hours || '').padStart(2, '0'),
    displayMinutes: (minutes || '').padStart(2, '0'),
    displaySeconds: (seconds || '').padStart(2, '0'),
  }
}
