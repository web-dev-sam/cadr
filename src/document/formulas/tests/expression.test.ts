import { describe, expect, it } from 'vitest'

import {
  evaluateExpression,
  isFormula,
  listNames,
  renameInFormula,
  renameReferences,
} from '../expression'
import type { Outcome } from '../expression'

const values = new Map([
  ['model_width', 80],
  ['wall', 2],
  ['comm', 3],
])

const readValue = (text: string, current?: number, percentOf?: number) => {
  const outcome = evaluateExpression(text, { values, current, percentOf })
  return outcome.ok ? outcome.value : undefined
}

const readReason = (text: string, percentOf?: number) => {
  const outcome = evaluateExpression(text, { values, current: 1, percentOf })
  return outcome.ok ? undefined : outcome.reason
}

it.each([
  ['42', 7, 42],
  ['85/2', 0, 42.5],
  ['2*(3+4) mm', 0, 14],
  ['-5', 20, -5],
  ['10 - -5', 0, 15],
  ['+10', 5, 15],
  ['*2', 7.5, 15],
  ['/4', 10, 2.5],
  ['+10', -5, 5],
  ['1,5', 0, 1.5],
  ['$model_width/2 + 5', 0, 45],
  ['-$wall*2', 0, -4],
  ['$comm mm', 0, 3],
])('reads %s with %d in the field as %d', (text, current, expected) => {
  expect(readValue(text, current)).toBe(expected)
})

it.each(['', 'abc', '1/0', '2*', '(3', '3)', '1..2', '1 2', '$'])(
  'refuses %s',
  text => {
    expect(readValue(text, 1)).toBeUndefined()
  },
)

it('reads a leading + as a sign when there is no current value', () => {
  expect(readValue('+10')).toBe(10)
  expect(readValue('*2')).toBeUndefined()
})

it.each([
  ['70-50%', 70, 15, 62.5],
  ['0-50%', 0, 1, -0.5],
  ['50%', 10, 20, 10],
  ['+10%', 100, 200, 120],
  ['-(10+10)%', 0, 50, -10],
])(
  'reads %s with %d in the field and a size of %d as %d',
  (text, current, size, expected) => {
    expect(readValue(text, current, size)).toBe(expected)
  },
)

describe('says why it refuses', () => {
  it.each([
    ['$model_wdth', 'There is no variable $model_wdth'],
    [
      'model_width',
      'Write a variable as $model_width, a layer as model_width.x',
    ],
    ['50%', 'This field has no size to take % of'],
    ['2*', 'Not a number or a formula'],
    ['1/0', 'Divides by zero'],
  ])('%s', (text, reason) => {
    expect(readReason(text)).toBe(reason)
  })
})

it.each([
  ['$wall', true],
  ['85/2', true],
  ['-$wall', true],
  ['42', false],
  ['-5 mm', false],
  ['+$wall', false],
  ['*2', false],
  ['$wall + 10%', false],
  ['', false],
])('keeps %s as a formula: %s', (text, expected) => {
  expect(isFormula(text)).toBe(expected)
})

it('lists and renames the variables a formula uses, whole names only', () => {
  const text = '$wall + $wall_inner * $wall'
  expect(listNames(text)).toEqual(['wall', 'wall_inner'])
  expect(renameInFormula(text, 'wall', 'side')).toBe(
    '$side + $wall_inner * $side',
  )
})

it('reads a layer field through the reader, and renames whole layer names only', () => {
  const read = (layer: string, field: string): Outcome =>
    layer === 'Lid' && field === 'top'
      ? { ok: true, value: 12 }
      : { ok: false, reason: `There is no layer ${layer}` }
  expect(evaluateExpression('Lid.top + $wall', { values, read })).toEqual({
    ok: true,
    value: 14,
  })
  expect(renameReferences('Lid.top + Lid_2.y', new Map([['Lid', 'Cap']]))).toBe(
    'Cap.top + Lid_2.y',
  )
})
