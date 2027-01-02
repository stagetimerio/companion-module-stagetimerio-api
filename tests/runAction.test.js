import { describe, test } from 'node:test'
import { deepEqual, equal, rejects, throws } from 'node:assert/strict'

import { actionIdType, loadActions } from '../src/actions.js'
import { parseAmount, runAction } from '../src/runAction.js'
import { fakeApi, fakeInstance, room, status, timer } from './helpers.js'

const message = (id, index) => ({ id, index, text: id, color: 'white', bold: false, uppercase: false, output: null })
const active = (id, fullscreen = false) => ({ ...message(id), fullscreen })

/** Two timers, `b` is the second in group 2. The server keeps `running`. */
function setup ({ live = status({ active_timer: timer('a') }), isConnected = true } = {}) {
  const timers = [timer('a', { cue_number: '1' }), timer('b', { cue_number: '2.1' })]
  const instance = fakeInstance({
    isConnected,
    room: room(),
    status: isConnected ? live : null,
    timers: new Map(isConnected ? timers.map((item) => [item.id, item]) : []),
    messages: new Map(isConnected ? [['m2', message('m2', 2)], ['m1', message('m1', 1)]] : []),
  })
  instance.apiClient = fakeApi((method, path) => {
    if (path === '/action:start') live = { ...live, playback: { ...live.playback, state: 'running' } }
    if (path === '/action:pause') live = { ...live, playback: { ...live.playback, state: 'paused' } }
    if (path === '') return { data: room() }
    if (path === '/rundown') return { included: { timers } }
    if (path === '/messages' && method === 'GET') return { data: { items: [message('m1', 1)] } }
    return { data: live }
  })
  return { instance, press: async (actionId, options = {}) => { instance.apiClient.sent.length = 0; await runAction(instance, actionId, options); return instance.apiClient.sent } }
}

const post = (verb, body = {}) => [['POST', `/action:${verb}`, body]]

test('each action has a way to run', () => {
  const instance = { setActionDefinitions: (definitions) => { instance.ids = Object.keys(definitions) } }
  loadActions(instance)
  deepEqual(instance.ids.sort(), Object.keys(actionIdType).sort())
})

test('transport', async () => {
  const { press } = setup()
  deepEqual(await press('start'), post('start'))
  deepEqual(await press('stop'), post('pause'))
  deepEqual(await press('next', { autostart: true }), post('next', { autostart: true }))
  deepEqual(await press('add_time', { amount: '30s' }), post('adjust-duration', { delta_ms: 30_000 }))
  deepEqual(await press('subtract_time', { amount: '5m' }), post('adjust-duration', { delta_ms: -300_000 }))
  deepEqual(await press('jump', { milliseconds: -10_000 }), post('jump-playhead', { delta_ms: -10_000 }))
  deepEqual(await press('start_flashing', { count: 999 }), post('flash', { state: 'on', count: 20 }))
})

test('a second start/stop waits for the answer of the first', async () => {
  const { instance } = setup()
  let answer
  const sendToRoom = instance.apiClient.sendToRoom.bind(instance.apiClient)
  instance.apiClient.sendToRoom = async (...call) => { const response = await sendToRoom(...call); await new Promise((resolve) => { answer = resolve }); return response }
  const presses = [runAction(instance, 'start_or_stop', {}), runAction(instance, 'start_or_stop', {})]
  await new Promise((resolve) => { setTimeout(resolve, 20) })
  equal(instance.apiClient.sent.length, 1)
  answer()
  await presses[0]
  await new Promise((resolve) => { setTimeout(resolve, 20) })
  equal(instance.apiClient.sent.length, 2)
  answer()
  await presses[1]
})

test('start/stop is one call, also without a connection', async () => {
  for (const isConnected of [true, false]) {
    deepEqual(await setup({ isConnected }).press('start_or_stop'), post('toggle-playback'))
  }
})

describe('timer', () => {
  test('the ID wins over the number, and the API finds the number', async () => {
    const { press } = setup()
    deepEqual(await press('start_timer', { index: '2.1', timer_id: '' }), post('start', { cue_number: '2.1' }))
    deepEqual(await press('start_timer', { index: 1 }), post('start', { cue_number: '1' }))
    deepEqual(await press('start_timer', { index: '1', timer_id: ' x ' }), post('start', { timer_id: 'x' }))
    await rejects(press('update_timer', { index: '7' }), /no timer with the number 7/)
    await rejects(press('start_timer', { index: ' ', timer_id: '' }), /Set a timer index/)
  })

  test('stop does not touch a different timer', async () => {
    const { press } = setup({ live: status({ active_timer: timer('a') }, { running: true }) })
    deepEqual(await press('stop_timer', { index: '2.1' }), [])
    deepEqual(await press('start_or_stop_timer', { index: '2.1' }), [])
    deepEqual(await press('stop_timer', { index: '1' }), post('pause'))
  })

  test('create and update', async () => {
    const { press } = setup()
    deepEqual(await press('create_timer', { name: 'New', minutes: '5' }), [['POST', '/timers', { name: 'New', duration_ms: 300_000 }]])
    deepEqual(await press('update_timer', { index: '2.1', seconds: '30' }), [['PATCH', '/timers/b', { duration_ms: 630_000 }]])
  })
})

describe('message', () => {
  test('without a target: the one that shows, else the first', async () => {
    deepEqual(await setup().press('show_message', { index: '', focus: true }), post('show-message', { state: 'on', message_id: 'm1', fullscreen: true }))
    const { press } = setup({ live: status({ active_messages: [active('m2')] }) })
    deepEqual(await press('show_or_hide_message', {}), post('show-message', { state: 'toggle', message_id: 'm2', fullscreen: false }))
    deepEqual(await press('hide_message', { index: '1' }), post('show-message', { state: 'off', message_id: 'm1' }))
    deepEqual(await press('hide_message', {}), post('show-message', { state: 'off' }))
  })

  test('the old focus actions change the message that shows', async () => {
    deepEqual(await setup().press('enable_focus'), [])
    const { press } = setup({ live: status({ active_messages: [active('m2', true)] }) })
    deepEqual(await press('toggle_focus'), post('show-message', { state: 'on', message_id: 'm2', fullscreen: false }))
  })

  test('create leaves the default color to the server', async () => {
    const { press } = setup()
    deepEqual(await press('create_message', { text: 'Hi', color: 0 }), [['POST', '/messages', { text: 'Hi', bold: false, uppercase: false }]])
    equal((await press('create_message', { text: 'Hi', color: 'red' }))[0][2].color, 'red')
  })
})

test('parseAmount', () => {
  deepEqual(['5s', '10m', '1h 30m', '-20s', ' 1m '].map(parseAmount), [5000, 600_000, 5_400_000, -20_000, 60_000])
  for (const bad of ['', 'abc', '5', '5x', '1m abc', undefined]) throws(() => parseAmount(bad), /Invalid amount/, String(bad))
})
