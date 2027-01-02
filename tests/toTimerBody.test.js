import { test } from 'node:test'
import { deepEqual, equal, throws } from 'node:assert/strict'
import { toClockTime, toTimerBody, toWholeNumber } from '../src/utils/toTimerBody.js'

const timezone = 'Europe/Berlin'
const empty = { name: '', speaker: '', notes: '', start_time: '', finish_time: '', hours: '', minutes: '', seconds: '', wrap_up_yellow: '', wrap_up_red: '', appearance: 0, type: 0, trigger: '0' }

test('the preset of Create timer', () => {
  deepEqual(toTimerBody({ ...empty, hours: '0', minutes: '10', seconds: '0', wrap_up_yellow: '60', wrap_up_red: '0' }, { timezone }), { duration_ms: 600_000, wrap_up: { yellow: { at_ms: 60_000 }, red: { at_ms: 0 } } })
})

test('empty options change nothing, and `clear_empty` clears texts and times', () => {
  deepEqual(toTimerBody({ ...empty, clear_empty: false }, { timezone }), {})
  deepEqual(toTimerBody({ ...empty, name: 'Keynote', clear_empty: true }, { timezone }), { name: 'Keynote', speaker: '', notes: '', start_time: null, finish_time: null })
})

test('a part of the duration keeps the other parts of the timer', () => {
  const durationMs = (1 * 3600 + 20 * 60 + 30) * 1000
  equal(toTimerBody({ minutes: '5' }, { timezone, durationMs }).duration_ms, (3600 + 5 * 60 + 30) * 1000)
  equal(toTimerBody({ hours: '0', minutes: '90', seconds: '0' }, { timezone, durationMs }).duration_ms, 90 * 60_000)
  equal(toTimerBody({ hours: '30' }, { timezone, durationMs: 26 * 3_600_000 }).duration_ms, 30 * 3_600_000)
})

test('labels', () => {
  deepEqual(toTimerBody({ label1_name: 'A', label1_color: '#f00', label3_name: 'C', label3_color: '' }, { timezone }).labels, [{ name: 'A', color: '#ff0000' }, { name: 'C', color: '#808080' }])
})

test('toWholeNumber takes digits only', () => {
  deepEqual(['1', ' 30 ', 0, '', undefined].map((value) => toWholeNumber('minutes', value)), [1, 30, 0, null, null])
  for (const odd of ['abc', '-5', '1.5', '$NA', '$(internal:x)', '0x10', '1e3', '+7']) throws(() => toWholeNumber('minutes', odd), /Invalid minutes/, odd)
})

test('toClockTime takes a clock time, and the date with time of old buttons', () => {
  equal(toClockTime('9:30', timezone), '09:30:00')
  equal(toClockTime(' 14:05:30 ', timezone), '14:05:30')
  equal(toClockTime('2026-10-06T09:00:00Z', timezone), '11:00:00')
  equal(toClockTime('2026-10-06T00:00:00+02:00', timezone), '00:00:00')
  equal(toClockTime('', timezone), null)
  for (const bad of ['soon', '11', '2026-10-06', '2026-99-99T00:00:00Z']) throws(() => toClockTime(bad, timezone), /Invalid time/, bad)
})

test('toTimerBody, a finish time button with a length from an old version', () => {
  deepEqual(toTimerBody({ type: 'finish_time', finish_time: '10:00', minutes: '10' }, { timezone: 'UTC' }), { finish_time: '10:00:00', type: 'finish_time' })
})
