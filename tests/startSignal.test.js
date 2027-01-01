import { test } from 'node:test'
import { equal } from 'node:assert/strict'

import { isLiveStart } from '../src/startSignal.js'
import { NOW as now } from './helpers.js'

test('isLiveStart', () => {
  equal(isLiveStart({ state: 'running', started_at: now }, now + 50), true, 'just started')
  equal(isLiveStart({ state: 'running', started_at: now + 400 }, now), true, 'sync to clock, a bit in the future')
  equal(isLiveStart({ state: 'running', started_at: now - 30_000 }, now), false, 'resume, or a reconnect')
  equal(isLiveStart({ state: 'paused', started_at: now }, now), false, 'stopped again')
  equal(isLiveStart({ state: 'running', started_at: null }, now), false, 'started before the server kept the start')
})
