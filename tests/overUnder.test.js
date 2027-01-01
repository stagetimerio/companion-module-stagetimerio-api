import { afterEach, describe, test } from 'node:test'
import { deepEqual, equal } from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'

import { computeOverUnder, formatOverUnder } from '../src/overUnder.js'
import { initialState } from '../src/state.js'
import { parseEvent, timingStreamStart, timingStreamStop, timingStreamUrl } from '../src/timingStream.js'

const MINUTE = 60_000
const END = Date.UTC(2027, 0, 1, 20)
const timing = { state: 'live', planned_end: END, expected_end: END, slips_from: END - 10 * MINUTE, over_under_ms: 0, over_under: 'on_time', tolerance_ms: MINUTE }

test('computeOverUnder moves with the clock from slips_from', () => {
  equal(computeOverUnder(timing, END - 11 * MINUTE).ms, 0)
  deepEqual(computeOverUnder(timing, END - 9 * MINUTE), { ms: MINUTE, state: 'over', expectedEnd: END + MINUTE })
  equal(computeOverUnder(timing, END - 9 * MINUTE - 1).state, 'on_time')
  equal(computeOverUnder({ ...timing, slips_from: null }, END).ms, 0)
  deepEqual(computeOverUnder({ ...timing, expected_end: END - 2 * MINUTE, slips_from: null }, END), { ms: -2 * MINUTE, state: 'under', expectedEnd: END - 2 * MINUTE })
})

test('computeOverUnder is null without a measurement', () => {
  equal(computeOverUnder(null, END), null)
  equal(computeOverUnder({ ...timing, over_under_ms: null }, END), null)
})

test('formatOverUnder uses the words of the controller', () => {
  const cases = { 0: 'ON TIME', 1000: 'ON TIME', '-1000': 'ON TIME', 2000: 'OVER 2s', '-40000': 'UNDER 40s', 60000: 'OVER 1m', 90000: 'OVER 1m 30s', 3600000: 'OVER 1h', 3605000: 'OVER 1h 5s', 6605000: 'OVER 1h 50m', 90000000: 'OVER 1d 1h' }
  for (const [ms, text] of Object.entries(cases)) equal(formatOverUnder(Number(ms)), text)
})

test('timingStreamUrl has the v2 address of the same server', () => {
  const url = (apiUrl) => timingStreamUrl({ id: 'abc:1', config: { apiUrl, roomId: 'ABCD1234', apiKey: '' } })
  equal(url('https://api.stagetimer.io/v1/'), 'https://api.stagetimer.io/v2/rooms/ABCD1234/events?events=timing&client_id=companion-abc_1')
  equal(url('http://localhost:3000/api/v1/'), 'http://localhost:3000/api/v2/rooms/ABCD1234/events?events=timing&client_id=companion-abc_1')
})

test('parseEvent ignores what is not an event', () => {
  equal(parseEvent('retry: 1000'), null)
  deepEqual(parseEvent('event: heartbeat\ndata: {"server_time":1}'), { event: 'heartbeat', data: { server_time: 1 } })
})

describe('stream', () => {
  /** @type {import('node:http').Server} */
  let server
  afterEach(() => {
    timingStreamStop()
    server.closeAllConnections()
    server.close()
  })

  /** Each request takes the next answer. The last answer repeats. */
  async function connect (answers) {
    const requests = []
    server = createServer((req, res) => {
      const answer = answers[Math.min(requests.length, answers.length - 1)]
      requests.push(req)
      answer(res)
    }).listen(0)
    await once(server, 'listening')
    const values = {}
    const instance = {
      id: 'test',
      config: { apiUrl: `http://127.0.0.1:${server.address().port}/v1/`, roomId: 'ABCD1234', apiKey: 'KEY' },
      state: structuredClone(initialState),
      log () {},
      checkFeedbacks () {},
      setVariableValues: (changed) => Object.assign(values, changed),
    }
    timingStreamStart(instance)
    return { requests, values, until: async (check) => { while (!check()) await new Promise((resolve) => setTimeout(resolve, 10)) } }
  }

  const send = (res, event, data) => res.write(`event: ${event}\ndata: ${JSON.stringify({ server_time: Date.now(), ...data })}\n\n`)
  const open = (res) => {
    res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8' })
    send(res, 'timing', { timing: { ...timing, expected_end: END + 90_000, slips_from: null } })
  }

  test('fills the variables and sends the key in the header', async () => {
    const { requests, values, until } = await connect([open])
    await until(() => values.overUnder === 'OVER 1m 30s')
    equal(values.overUnderAsMs, 90_000)
    equal(values.overUnderState, 'over')
    equal(requests[0].headers.authorization, 'Bearer KEY')
  })

  test('connects again after the server ends the stream', { timeout: 10_000 }, async () => {
    const { requests, until } = await connect([(res) => { open(res); send(res, 'disconnect', { reason: 'server_restart' }); res.end() }, open])
    await until(() => requests.length === 2)
  })

  test('stops after `replaced` and clears the variables', async () => {
    const { requests, values, until } = await connect([(res) => { open(res); setTimeout(() => { send(res, 'disconnect', { reason: 'replaced' }); res.end() }, 100) }])
    await until(() => values.overUnder === 'OVER 1m 30s')
    await until(() => values.overUnder === '')
    await new Promise((resolve) => setTimeout(resolve, 1500))
    equal(requests.length, 1)
  })

  test('stops on a server without API v2', async () => {
    const { requests, values } = await connect([(res) => res.writeHead(404).end()])
    await new Promise((resolve) => setTimeout(resolve, 2500))
    equal(requests.length, 1)
    equal(values.overUnder, '')
  })
})
