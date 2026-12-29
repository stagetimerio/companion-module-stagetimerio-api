import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { ApiClient } from '../src/api.js'
import { socketStart, socketStop } from '../src/socket.js'
import { userAgent } from '../src/userAgent.js'

/** Local server that records the User-Agent of each request */
async function startServer (t) {
  const seen = {}
  const server = createServer((req, res) => {
    if (!req.url.includes('socket.io')) {
      seen.http = req.headers['user-agent']
      res.setHeader('Content-Type', 'application/json')
      return res.end('{"ok":true,"data":{}}')
    }
    seen.polling = req.headers['user-agent']
    // Engine.IO handshake that offers the websocket upgrade
    res.end('0' + JSON.stringify({ sid: 'test', upgrades: ['websocket'], pingInterval: 25000, pingTimeout: 20000, maxPayload: 1e6 }))
  })
  const upgraded = new Promise((resolve) => {
    server.on('upgrade', (req, socket) => {
      seen.websocket = req.headers['user-agent']
      socket.destroy()
      resolve()
    })
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => {
    server.closeAllConnections()
    server.close()
  })
  return { seen, upgraded, apiUrl: `http://127.0.0.1:${server.address().port}/v1/` }
}

test('user agent is the module name and version', () => {
  assert.match(userAgent, /^stagetimer-companion\/\d+\.\d+\.\d+/)
})

test('HTTP requests send the user agent', async (t) => {
  const { seen, apiUrl } = await startServer(t)
  await new ApiClient({ apiUrl, apiKey: 'key', roomId: 'room' }).send('get_room')
  assert.equal(seen.http, userAgent)
})

test('the socket sends the user agent on polling and websocket', { timeout: 5000 }, async (t) => {
  const { seen, upgraded, apiUrl } = await startServer(t)
  const instance = {
    config: { apiUrl, apiKey: 'key', roomId: 'room' },
    log () {},
    updateStatus () {},
    setVariableValues () {},
    checkFeedbacks () {},
  }
  t.after(socketStop)
  socketStart(instance)
  await upgraded
  assert.equal(seen.polling, userAgent)
  assert.equal(seen.websocket, userAgent)
})
