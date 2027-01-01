import { test } from 'node:test'
import { equal } from 'node:assert/strict'

import { isLiveFreshStart } from '../src/startSignal.js'
import { NOW as now } from './helpers.js'

const check = (running, kickoff, last_stop, serverTime) => isLiveFreshStart({ running, kickoff, last_stop }, serverTime)

test('isLiveFreshStart', () => {
  equal(check(true, now, now, now + 50), true, 'just started')
  equal(check(true, now + 400, now + 400, now), true, 'sync to clock, a bit in the future')
  equal(check(true, now - 30_000, now - 10_000, now), false, 'resume')
  equal(check(false, now, now, now), false, 'stopped')
  equal(check(true, now, now, now + 30_000), false, 'old, as on a reconnect')
})
