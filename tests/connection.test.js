import { afterEach, describe, test } from 'node:test'
import { deepEqual, equal, match, ok } from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'

import { ApiClient, ApiError } from '../src/api.js'
import { connectionStart, connectionStop } from '../src/connection.js'
import { parseEvent, retryDelay } from '../src/eventStream.js'
import { userAgent } from '../src/userAgent.js'
import { fakeInstance, room, status, timer } from './helpers.js'

/** A small Stagetimer server. `streams` are the answers to each stream request, the last one repeats. */
let server
afterEach(() => {
  connectionStop()
  server?.closeAllConnections()
  server?.close()
})

const send = (res, event, data = {}) => res.write(`event: ${event}\ndata: ${JSON.stringify({ server_time: Date.now(), ...data })}\n\n`)
const open = (res) => {
  res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8' })
  send(res, 'ready', { license_notice: null })
  send(res, 'status', { status: status({ active_timer: timer('a') }) })
}
const problem = (httpStatus, code, detail) => (res) => res.writeHead(httpStatus, { 'Content-Type': 'application/problem+json' }).end(JSON.stringify({ code, detail }))

async function connect (streams, onList = () => {}) {
  const requests = { streams: [], lists: 0 }
  server = createServer(async (req, res) => {
    if (req.url.includes('/events')) {
      const answer = streams[Math.min(requests.streams.length, streams.length - 1)]
      requests.streams.push(req)
      return answer(res)
    }
    requests.lists += 1
    await onList(req, res)
    if (res.writableEnded) return
    const body = req.url.endsWith('/rundown') ? { included: { timers: [timer('a', { name: 'Opening' })] } } : { data: req.url.endsWith('/messages') ? { items: [] } : room() }
    res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(body))
  }).listen(0)
  await once(server, 'listening')
  const instance = fakeInstance()
  instance.apiClient = new ApiClient({ apiUrl: `http://127.0.0.1:${server.address().port}/v2/`, apiKey: 'KEY', roomId: 'ABCD1234' })
  connectionStart(instance)
  const until = async (check) => { while (!check()) await new Promise((resolve) => setTimeout(resolve, 5)) }
  return { instance, requests, until }
}

describe('connection', { timeout: 10_000 }, () => {
  test('loads the room, and sends the key and the user agent in headers', async () => {
    const { instance, requests, until } = await connect([open])
    await until(() => instance.variables.connected)
    equal(instance.variables.currentTimerName, 'Opening')
    equal(instance.status[0], 'ok')
    const [{ headers, url }] = requests.streams
    equal(headers.authorization, 'Bearer KEY')
    equal(headers['user-agent'], userAgent)
    equal(url.includes('KEY'), false)
  })

  test('keeps a change that comes while the lists load', async () => {
    let stream
    const { instance, until } = await connect([(res) => { stream = res; open(res) }], async (req) => {
      if (!req.url.endsWith('/rundown')) return
      send(stream, 'timer', { change: 'modified', id: 'a', timer: timer('a', { name: 'Renamed' }) })
      await new Promise((resolve) => setTimeout(resolve, 50))
    })
    await until(() => instance.variables.connected)
    equal(instance.variables.currentTimerName, 'Renamed')
  })

  test('connects again after a planned end, and `connected` stays true', async () => {
    const { instance, requests, until } = await connect([(res) => { open(res); setTimeout(() => { send(res, 'disconnect', { reason: 'lifetime' }); res.end() }, 100) }, open])
    await until(() => instance.variables.connected)
    const seen = new Set()
    const set = instance.setVariableValues
    instance.setVariableValues = (values) => { if ('connected' in values) seen.add(values.connected); set(values) }
    await until(() => requests.streams.length === 2)
    equal(seen.has(false), false)
  })

  test('connects again when the connection breaks, and the timer keeps its values', async () => {
    const { instance, requests, until } = await connect([(res) => { open(res); setTimeout(() => res.destroy(), 100) }, open])
    await until(() => instance.variables.connected)
    await until(() => !instance.variables.connected)
    equal(instance.variables.currentTimerName, 'Opening')
    await until(() => instance.variables.connected)
    equal(requests.streams.length, 2)
  })

  test('connects again when a list fails', async () => {
    let fails = 1
    const { instance, requests, until } = await connect([open], (_req, res) => { if (fails-- > 0) problem(503, 'service.busy', 'Busy')(res) })
    await until(() => instance.variables.connected)
    equal(requests.streams.length, 2)
  })

  test('shows why the server refuses', async () => {
    const { instance, until } = await connect([problem(401, 'auth.legacy_key', 'This key has the format of API v1.')])
    await until(() => instance.status[0] !== 'connecting')
    equal(instance.status[0], 'authentication_failure')
    equal(instance.status[1], 'This key has the format of API v1.')
  })

  test('says it when the server has no API v2', async () => {
    const { instance, until } = await connect([(res) => res.writeHead(404).end('<html>')])
    await until(() => instance.status[0] !== 'connecting')
    match(instance.status[1], /has no API v2/)
  })
})

test('retryDelay: fast after a planned end, slower for each failure, slow after a refusal', () => {
  const between = (ms, low, high) => ok(ms >= low && ms <= high, String(ms))
  between(retryDelay(null, 0), 500, 1000)
  between(retryDelay(new ApiError('x'), 1), 1000, 2000)
  between(retryDelay(new ApiError('x'), 20), 15_000, 30_000)
  equal(retryDelay(new ApiError('x', { status: 401 }), 1), 60_000)
  equal(retryDelay(new ApiError('x', { status: 429, retryAfterMs: 75_000 }), 1), 75_000)
})

test('parseEvent ignores what is not an event', () => {
  equal(parseEvent('retry: 1000'), null)
  deepEqual(parseEvent('event: heartbeat\ndata: {"server_time":1}'), { event: 'heartbeat', data: { server_time: 1 } })
})
