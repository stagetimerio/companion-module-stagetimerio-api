import { describe, test } from 'node:test'
import { deepEqual, equal } from 'node:assert/strict'

import { applyEvent, applySnapshot, render } from '../src/state.js'
import { fakeInstance, room, status, timer } from './helpers.js'

const send = (instance, event, data) => applyEvent(instance, event, { server_time: Date.now(), ...data })

describe('events', () => {
  test('change one timer, and remove one', () => {
    const instance = fakeInstance()
    applySnapshot(instance, { room: room(), timers: [timer('a'), timer('b')], messages: [] })
    send(instance, 'status', { status: status({ active_timer: timer('a') }) })
    send(instance, 'timer', { change: 'modified', id: 'a', timer: timer('a', { name: 'New' }) })
    send(instance, 'timer', { change: 'removed', id: 'b' })
    equal(instance.variables.currentTimerName, 'New')
    deepEqual([...instance.state.timers.keys()], ['a'])
  })

  test('a flash ends by itself, -1 stays until a 0', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const instance = fakeInstance()
    send(instance, 'flash', { count: 1 })
    send(instance, 'flash', { count: 3 })
    t.mock.timers.tick(1500)
    equal(instance.view.feedbacks.isFlashing, true, 'the first flash must not end the second one')
    t.mock.timers.tick(2000)
    equal(instance.view.feedbacks.isFlashing, false)
    send(instance, 'flash', { count: -1 })
    t.mock.timers.tick(60_000)
    equal(instance.view.feedbacks.isFlashing, true)
    send(instance, 'flash', { count: 0 })
    equal(instance.view.feedbacks.isFlashing, false)
  })
})

describe('render', () => {
  test('sends only what changed', () => {
    const instance = fakeInstance()
    render(instance)
    const sent = []
    instance.setVariableValues = (values) => sent.push(Object.keys(values))
    instance.feedbackChecks.length = 0
    send(instance, 'status', { status: status({ room_id: '', blackout: true }) })
    deepEqual(instance.feedbackChecks, ['blackoutEnabled'])
    equal(sent.flat().includes('roomName'), false)
  })

  test('defines a field variable before its value, and keeps it on a timer without the field', () => {
    const instance = fakeInstance()
    const ids = () => instance.definitions.map(({ variableId }) => variableId)
    send(instance, 'status', { status: status({ active_timer: timer('a', { fields: { vlc: 14 } }) }) })
    equal(instance.variables['currentTimerField.vlc'], 14)
    equal(ids().includes('nextTimerField.vlc'), true)
    send(instance, 'status', { status: status({ active_timer: timer('b') }) })
    equal(instance.variables['currentTimerField.vlc'], undefined)
    equal(ids().includes('currentTimerField.vlc'), true)
  })
})

test('lastStartedAt comes together with the timer it started, so a trigger reads the right timer', () => {
  const instance = fakeInstance()
  const now = Date.now()
  send(instance, 'status', { status: status({ active_timer: timer('a', { name: 'A' }) }) })
  equal(instance.variables.lastStartedAt, '')
  const batches = []
  instance.setVariableValues = (values) => batches.push(values)
  send(instance, 'status', { status: status({ active_timer: timer('b', { name: 'B' }) }, { running: true, started_at: now, ends_at: now + 60_000, total_ms: 60_000 }) })
  deepEqual([batches.length, batches[0].lastStartedAt, batches[0].currentTimerName], [1, now, 'B'])
})
