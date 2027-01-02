import { actionIdType } from './actions.js'

const timerActionIds = new Set([actionIdType.create_timer, actionIdType.update_timer])

/**
 * Makes an upgrade script that stores number options of the Create/Update timer
 * actions as text, after those fields changed from number fields to text fields
 * (to allow variables). Text values are left alone, so it is safe to run twice.
 *
 * Each script keeps its own fixed list of keys: a released script must never change.
 *
 * @param {string[]} keys - option ids to convert
 * @returns {import('@companion-module/base').CompanionStaticUpgradeScript<any>}
 */
function numberOptionsToText (keys) {
  return (_context, { actions }) => {
    const updatedActions = []

    for (const action of actions) {
      if (!timerActionIds.has(action.actionId)) continue
      const numberKeys = keys.filter((key) => typeof action.options[key] === 'number')
      if (numberKeys.length === 0) continue
      for (const key of numberKeys) action.options[key] = String(action.options[key])
      updatedActions.push(action)
    }

    return { updatedConfig: null, updatedActions, updatedFeedbacks: [] }
  }
}

/** v2.9.0: hours, minutes and seconds accept variables */
export const durationFieldsToText = numberOptionsToText(['hours', 'minutes', 'seconds'])

/** v2.9.0: wrap up yellow and red accept variables */
export const wrapUpFieldsToText = numberOptionsToText(['wrap_up_yellow', 'wrap_up_red'])

const V2_WORDS = {
  COUNTDOWN: 'countdown',
  COUNTUP: 'count_up',
  TOD: 'time_of_day',
  COUNTDOWN_TOD: 'countdown_and_time_of_day',
  COUNTUP_TOD: 'count_up_and_time_of_day',
  HIDDEN: 'hidden',
  DURATION: 'duration',
  FINISH_TIME: 'finish_time',
  MANUAL: 'manual',
  LINKED: 'linked',
  SCHEDULED: 'scheduled',
}

/**
 * v3.0.0: the module uses API v2. It flashes 20 times at most, and has new words for the choices of a timer.
 *
 * @type {import('@companion-module/base').CompanionStaticUpgradeScript<StagetimerConfig>}
 */
export const apiV1ToV2 = (_context, { config, actions }) => {
  const isOldUrl = /\/v1\/$/.test(config?.apiUrl ?? '')
  const flashes = actions.filter(({ actionId, options }) => actionId === 'start_flashing' && options.count > 20)
  for (const { options } of flashes) options.count = 20
  const timers = actions.filter(({ actionId, options }) => timerActionIds.has(actionId) && ['appearance', 'type', 'trigger'].some((key) => V2_WORDS[options[key]]))
  for (const { options } of timers) {
    for (const key of ['appearance', 'type', 'trigger']) options[key] = V2_WORDS[options[key]] ?? options[key]
  }
  return {
    updatedConfig: isOldUrl ? { ...config, apiUrl: config.apiUrl.replace(/\/v1\/$/, '/v2/') } : null,
    updatedActions: [...flashes, ...timers],
    updatedFeedbacks: [],
  }
}

/** Upgrade scripts run in order and are tracked by index: only ever append */
export const UpgradeScripts = [
  durationFieldsToText,
  wrapUpFieldsToText,
  apiV1ToV2,
]
