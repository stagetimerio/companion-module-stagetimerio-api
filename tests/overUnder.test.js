import { test } from 'node:test'
import { deepEqual, equal } from 'node:assert/strict'

import { computeOverUnder, formatOverUnder } from '../src/overUnder.js'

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
