import { describe, test } from 'node:test'
import { deepEqual, equal } from 'node:assert/strict'

import { loadActions, messageIndexOrVariableRegex, timerIndexOrVariableRegex, wholeNumberOrVariableRegex } from '../src/actions.js'
import { UpgradeScripts, apiV1ToV2, durationFieldsToText, wrapUpFieldsToText } from '../src/upgrades.js'

function loadedInstance () {
  const instance = { setActionDefinitions: (definitions) => { instance.definitions = definitions } }
  loadActions(instance)
  return instance
}

describe('upgrades.durationFieldsToText', () => {
  test('stores old number values as text on create/update timer actions', () => {
    const actions = [
      { id: 'a', controlId: 'c', actionId: 'update_timer', options: { hours: 0, minutes: 10, seconds: 0 } },
      { id: 'b', controlId: 'c', actionId: 'create_timer', options: { hours: '1', minutes: '2', seconds: '3' } },
      { id: 'd', controlId: 'c', actionId: 'add_time', options: { amount: '1m' } },
    ]
    const result = durationFieldsToText({ currentConfig: {} }, { config: null, secrets: null, actions, feedbacks: [] })
    deepEqual(result.updatedActions.map((a) => a.id), ['a'])
    deepEqual(result.updatedActions[0].options, { hours: '0', minutes: '10', seconds: '0' })
  })
})

describe('upgrades.wrapUpFieldsToText', () => {
  const upgrade = (actions) => wrapUpFieldsToText({ currentConfig: {} }, { config: null, secrets: null, actions, feedbacks: [] })

  test('stores old number values as text, and leaves the duration fields to the earlier script', () => {
    const actions = [
      { id: 'a', controlId: 'c', actionId: 'create_timer', options: { hours: 0, wrap_up_yellow: 60, wrap_up_red: 15 } },
      { id: 'b', controlId: 'c', actionId: 'update_timer', options: { wrap_up_yellow: '$(internal:custom_y)', wrap_up_red: '' } },
    ]
    const result = upgrade(actions)
    deepEqual(result.updatedActions.map((a) => a.id), ['a'])
    deepEqual(result.updatedActions[0].options, { hours: 0, wrap_up_yellow: '60', wrap_up_red: '15' })
  })

  test('the duration script leaves the wrap-up fields alone', () => {
    const actions = [{ id: 'a', controlId: 'c', actionId: 'create_timer', options: { wrap_up_yellow: 60, wrap_up_red: 15 } }]
    const result = durationFieldsToText({ currentConfig: {} }, { config: null, secrets: null, actions, feedbacks: [] })
    deepEqual(result.updatedActions, [])
  })

  test('the scripts stay in release order', () => {
    deepEqual(UpgradeScripts, [durationFieldsToText, wrapUpFieldsToText, apiV1ToV2])
  })
})

describe('upgrades.apiV1ToV2', () => {
  const upgrade = (config, actions = []) => apiV1ToV2({ currentConfig: {} }, { config, secrets: null, actions, feedbacks: [] })

  test('moves the API URL, also of the desktop app, and only once', () => {
    equal(upgrade({ roomId: 'X', apiUrl: 'https://api.stagetimer.io/v1/' }).updatedConfig.apiUrl, 'https://api.stagetimer.io/v2/')
    equal(upgrade({ apiUrl: 'http://192.168.1.5:3000/api/v1/' }).updatedConfig.apiUrl, 'http://192.168.1.5:3000/api/v2/')
    equal(upgrade({ apiUrl: 'https://api.stagetimer.io/v2/' }).updatedConfig, null)
    equal(upgrade(null).updatedConfig, null)
  })

  test('limits the flashes', () => {
    const actions = [{ id: 'a', actionId: 'start_flashing', options: { count: 999 } }, { id: 'b', actionId: 'start_flashing', options: { count: 3 } }]
    deepEqual(upgrade(null, actions).updatedActions, [{ id: 'a', actionId: 'start_flashing', options: { count: 20 } }])
  })

  test('has the new words for the choices of a timer', () => {
    const actions = [{ id: 'a', actionId: 'create_timer', options: { type: 'FINISH_TIME', appearance: 'COUNTUP_TOD', trigger: 0, name: 'MANUAL' } }]
    deepEqual(upgrade(null, actions).updatedActions[0].options, { type: 'finish_time', appearance: 'count_up_and_time_of_day', trigger: 0, name: 'MANUAL' })
    deepEqual(upgrade(null, actions).updatedActions, [])
  })
})

describe('actions: create/update timer durations', () => {
  test('hours, minutes, seconds and wrap-ups are textinputs with useVariables, so Companion 4.1+ resolves variables in them', () => {
    const { definitions } = loadedInstance()
    for (const actionId of ['create_timer', 'update_timer']) {
      for (const key of ['hours', 'minutes', 'seconds', 'wrap_up_yellow', 'wrap_up_red']) {
        const field = definitions[actionId].options.find((option) => option.id === key)
        deepEqual([field.type, field.useVariables, field.regex], ['textinput', true, wholeNumberOrVariableRegex], `${actionId}.${key}`)
      }
    }
  })
})

describe('actions.wholeNumberOrVariableRegex', () => {
  // Companion's `/pattern/flags` string format
  const [, pattern, flags] = wholeNumberOrVariableRegex.match(/^\/(.*)\/([a-z]*)$/)
  const regex = new RegExp(pattern, flags)

  test('accepts blank, digits and a single variable', () => {
    for (const ok of ['', '0', '10', ' 90 ', '$(internal:custom_minutes)', '$(this:page)', '$(stagetimer:currentTimerId)']) {
      equal(regex.test(ok), true, ok)
    }
  })

  test('rejects text, signs, decimals and numbers mixed with text', () => {
    for (const bad of ['1asd', '15wefwefewf', 'abc', '-5', '1.5', '0x10', '1e3', '$NA', '1$(internal:x)', '$(a)$(b)']) {
      equal(regex.test(bad), false, bad)
    }
  })
})

describe('actions: Update timer leaves empty fields alone', () => {
  test('a new Update timer button starts with empty duration and wrap-up fields, Create timer keeps its defaults', () => {
    const { definitions } = loadedInstance()
    const defaults = (actionId) => Object.fromEntries(definitions[actionId].options
      .filter((o) => ['hours', 'minutes', 'seconds', 'wrap_up_yellow', 'wrap_up_red', 'clear_empty'].includes(o.id))
      .map((o) => [o.id, o.default]))
    deepEqual(defaults('update_timer'), { hours: '', minutes: '', seconds: '', wrap_up_yellow: '', wrap_up_red: '', clear_empty: false })
    deepEqual(defaults('create_timer'), { hours: '0', minutes: '10', seconds: '0', wrap_up_yellow: '60', wrap_up_red: '15' })
  })
})

/** Turns Companion's `/pattern/flags` string into a RegExp */
function companionRegex (str) {
  const [, pattern, flags] = str.match(/^\/(.*)\/([a-z]*)$/)
  return new RegExp(pattern, flags)
}

describe('actions: index fields', () => {
  test('every index field has the regex for its kind', () => {
    const { definitions } = loadedInstance()
    let timerFields = 0
    let messageFields = 0
    for (const [actionId, def] of Object.entries(definitions)) {
      for (const field of def.options || []) {
        if (field.id !== 'index') continue
        const isTimer = field.label === 'Timer index'
        equal(field.regex, isTimer ? timerIndexOrVariableRegex : messageIndexOrVariableRegex, actionId)
        if (isTimer) timerFields++
        else messageFields++
      }
    }
    equal(timerFields > 0 && messageFields > 0, true)
  })

  test('timer index: accepts blank, cue numbers, group cues and variables', () => {
    const regex = companionRegex(timerIndexOrVariableRegex)
    for (const ok of ['', '1', ' 12 ', '2.1', '10.10', '$(internal:cue)', '$(this:page).1', '2.$(internal:x)', '$(a).$(b)']) {
      equal(regex.test(ok), true, ok)
    }
    for (const bad of ['0', '01', '2.0', '1.', '.1', '1.2.3', '-1', '1.5e2', 'abc', '1a', '$(a)$(b)', '1$(a)']) {
      equal(regex.test(bad), false, bad)
    }
  })

  test('message index: accepts blank, whole numbers from 1 and a variable', () => {
    const regex = companionRegex(messageIndexOrVariableRegex)
    for (const ok of ['', '1', ' 3 ', '$(internal:msg)']) equal(regex.test(ok), true, ok)
    for (const bad of ['0', '01', '2.1', '-1', 'abc', '1a', '$(a)$(b)']) equal(regex.test(bad), false, bad)
  })
})

describe('actions: dropdown labels', () => {
  const firstChoices = (definitions, actionId) => Object.fromEntries(definitions[actionId].options
    .filter((o) => o.type === 'dropdown')
    .map((o) => [o.id, o.choices[0]]))

  test('Update timer reads (Unchanged), Create timer and Create message read (Default)', () => {
    const { definitions } = loadedInstance()
    const unchanged = { id: 0, label: '(Unchanged)' }
    const dflt = { id: 0, label: '(Default)' }
    deepEqual(firstChoices(definitions, 'update_timer'), { appearance: unchanged, type: unchanged, trigger: unchanged })
    deepEqual(firstChoices(definitions, 'create_timer'), { appearance: dflt, type: dflt, trigger: dflt })
    deepEqual(firstChoices(definitions, 'create_message'), { color: dflt })
  })
})
