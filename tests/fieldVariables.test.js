import { describe, test } from 'node:test'
import { deepEqual, equal } from 'node:assert/strict'

import {
  buildFieldValues,
  fieldVariableDefinitions,
  slugifyFieldKey,
  toVariableValue,
} from '../src/fieldVariables.js'

describe('fieldVariables.slugifyFieldKey', () => {
  test('makes a valid Companion ID', () => {
    equal(slugifyFieldKey('VT image'), 'vt_image')
    equal(slugifyFieldKey('  auto-go!  '), 'auto_go')
    equal(slugifyFieldKey('Größe'), 'gro_e')
    equal(slugifyFieldKey('Café'), 'cafe')
  })

  test('is empty when no usable character remains', () => {
    equal(slugifyFieldKey('日本語'), '')
  })
})

describe('fieldVariables.toVariableValue', () => {
  test('keeps scalars', () => {
    equal(toVariableValue('a'), 'a')
    equal(toVariableValue(14), 14)
    equal(toVariableValue(false), false)
    equal(toVariableValue(0), 0)
  })

  test('turns nested values into a JSON string', () => {
    equal(toVariableValue([{ name: 'Intro', at: 2 }]), '[{"name":"Intro","at":2}]')
    equal(toVariableValue({ a: 1 }), '{"a":1}')
  })

  test('turns null into undefined', () => {
    equal(toVariableValue(null), undefined)
  })
})

describe('fieldVariables.fieldVariableDefinitions', () => {
  test('defines a current and a next variable for each slug', () => {
    deepEqual(fieldVariableDefinitions(new Set(['vlc'])).map((d) => d.variableId), [
      'currentTimerField.vlc',
      'nextTimerField.vlc',
    ])
  })
})

describe('fieldVariables.buildFieldValues', () => {
  test('reports new slugs, and sets a value for each of the two timers', () => {
    const { newSlugs, values } = buildFieldValues(new Set(['old']), { 'VT image': 'a.png' }, { vlc: 14 })
    deepEqual(newSlugs, ['vt_image', 'vlc'])
    deepEqual(values, {
      'currentTimerField.old': undefined,
      'nextTimerField.old': undefined,
      'currentTimerField.vt_image': 'a.png',
      'nextTimerField.vt_image': undefined,
      'currentTimerField.vlc': undefined,
      'nextTimerField.vlc': 14,
    })
  })

  test('skips a key without a usable slug', () => {
    deepEqual(buildFieldValues(new Set(), { '日本語': 'x' }), { newSlugs: [], values: {} })
  })
})
