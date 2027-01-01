import { test } from 'node:test'
import { match } from 'node:assert/strict'
import { userAgent } from '../src/userAgent.js'

test('user agent is the module name and version', () => {
  match(userAgent, /^stagetimer-companion\/\d+\.\d+\.\d+/)
})
