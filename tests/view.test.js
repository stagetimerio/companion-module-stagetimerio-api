import { describe, test } from 'node:test'
import { deepEqual, equal } from 'node:assert/strict'

import { createState } from '../src/state.js'
import { createView, getTimerPhase } from '../src/view.js'
import { NOW, room, status, timer } from './helpers.js'

const view = (state, now = NOW) => createView({ ...createState(), room: room(), ...state }, now)
const withTimers = (active, next, playback) => ({
  status: status({ active_timer: active, next_timer: next }, playback),
  timers: new Map([active, next].filter(Boolean).map((item) => [item.id, item])),
})

test('getTimerPhase', () => {
  const values = { wrap_up: { yellow: { at_ms: 60_000 }, red: { at_ms: 15_000 } } }
  const phases = [180_000, 60_000, 15_000, 0, -1000].map((ms) => getTimerPhase(ms, values))
  deepEqual(phases, ['default', 'yellow', 'red', 'zero', 'negative'])
})

test('no variable is undefined before the first data, or Companion shows $NA', () => {
  const { variables } = createView(createState(), NOW)
  deepEqual(Object.entries(variables).filter(([, value]) => value === undefined), [])
  equal(variables.connected, false)
})

describe('clock', () => {
  const active = timer('a', { duration_ms: 600_000 })

  test('runs without an event, and corrects the clock of this computer', () => {
    const state = { ...withTimers(active, null, { running: true }), serverTimeDiff: 5000 }
    equal(view(state, NOW + 5000).variables.timeDisplay, '10:00')
    equal(view(state, NOW + 65_000).variables.timeDisplay, '9:00')
    equal(view(state, NOW + 65_000).variables.currentTimerRemainingAsMs, 540_000)
  })

  test('stands still in a pause', () => {
    const state = withTimers(active, null, { state: 'paused', started_at: NOW, remaining_ms: 540_000 })
    equal(view(state, NOW + 999_000).variables.timeDisplay, '9:00')
  })

  test('sets the feedbacks of each phase', () => {
    const on = (ms) => Object.entries(view(withTimers(active, null, { running: true }), NOW + ms).feedbacks).filter(([, value]) => value === true).map(([id]) => id)
    deepEqual(on(0), ['isRunning', 'isOnTime'])
    deepEqual(on(550_000), ['isRunning', 'isYellowPhase'])
    deepEqual(on(590_000), ['isRunning', 'isRedPhase'])
    deepEqual(on(600_000), ['isRunning', 'isOverTime'])
  })

  test('a TIME_WARP timer shows the warped time, and keeps the real time in the other variables', () => {
    const { variables, feedbacks } = view(withTimers(active, null, { running: true, speed: 0.5 }), NOW + 300_000)
    equal(variables.timeDisplay, '2:30')
    equal(variables.currentTimerRemaining, '0:05:00')
    equal(feedbacks.isOnTime, true)
  })
})

describe('current and next timer', () => {
  test('show the full timer, and fall back to the values of the status', () => {
    const live = { id: 'b', name: 'Live', speaker: '', type: 'duration', appearance: 'countdown', duration_ms: 60_000, wrap_up: { yellow: { at_ms: 0 }, red: { at_ms: 0 } }, cue_number: '2.1', group: null }
    const full = timer('a', { name: 'Full', notes: 'Hi', labels: [{ name: 'AV', color: '#ff0000' }, { name: 'VIP', color: '#00ff00' }], group: { id: 'g1', title: 'Keynotes', color: '#9f1239' } })
    const { variables } = view({ status: status({ active_timer: { ...live, id: 'a' }, next_timer: live }), timers: new Map([['a', full]]) })
    deepEqual([variables.currentTimerName, variables.currentTimerNotes, variables.currentTimerLabels, variables.currentTimerLabel3], ['Full', 'Hi', 'AV, VIP', ''])
    deepEqual([variables.currentTimerGroup, variables.currentTimerGroupId, variables.currentTimerGroupColor], ['Keynotes', 'g1', '#9f1239'])
    deepEqual([variables.nextTimerName, variables.nextTimerNotes, variables.nextTimerIndex, variables.nextTimerDuration], ['Live', '', '2.1', '0:01:00'])
  })

  test('are empty without a timer, so a button can see the end of the rundown', () => {
    const { variables } = view(withTimers(timer('a'), null))
    deepEqual(Object.entries(variables).filter(([id, value]) => id.startsWith('nextTimer') && value !== ''), [])
  })

  test('the start time does not depend on a timezone', () => {
    const state = { ...withTimers(timer('a', { start_time: '14:05:00' }), null), room: room({ timezone: 'Australia/Sydney' }) }
    const { variables } = view(state)
    deepEqual([variables.currentTimerStartTime, variables.currentTimerStartTime24h], ['14:05:00', '14:05:00'])
    equal(variables.currentTimerStartTime12h.replace(/\s/g, ' ').toLowerCase(), '02:05:00 pm')
  })

  test('fields become variables and JSON', () => {
    const { variables, newSlugs } = view(withTimers(timer('a', { fields: { 'VT image': 'a.png' } }), timer('b')))
    equal(variables['currentTimerField.vt_image'], 'a.png')
    equal(variables['nextTimerField.vt_image'], undefined)
    equal(variables.currentTimerFields, '{"VT image":"a.png"}')
    equal(variables.nextTimerFields, '')
    deepEqual(newSlugs, ['vt_image'])
  })
})

test('the message that shows', () => {
  const message = { id: 'm1', text: 'Please wrap up', color: 'red', bold: true, uppercase: false, fullscreen: true, output: null }
  const shown = view({ status: status({ active_messages: [message] }) })
  deepEqual([shown.variables.currentMessageId, shown.variables.currentMessageText, shown.variables.currentMessageColor], ['m1', 'Please wrap up', 'red'])
  deepEqual([shown.feedbacks.messageIsShowing, shown.feedbacks.focusEnabled], [true, true])
  const hidden = view({ status: status() })
  deepEqual([hidden.variables.currentMessageText, hidden.feedbacks.messageIsShowing], ['', false])
})
