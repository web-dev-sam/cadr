import { expect, it } from 'vitest'

import { evaluateExpression } from '../expression'

it.each([
  ['42', 7, 42],
  ['85/2', 0, 42.5],
  ['2*(3+4) mm', 0, 14],
  ['-5', 20, -5],
  ['10 - -5', 0, 15],
  ['+10', 5, 15],
  ['*2', 7.5, 15],
  ['/4', 10, 2.5],
  ['1,5', 0, 1.5],
])('reads %s with %d in the field as %d', (text, current, expected) => {
  expect(evaluateExpression(text, current)).toBe(expected)
})

it.each(['', 'abc', '1/0', '2*', '(3', '3)', '1..2'])('refuses %s', text => {
  expect(evaluateExpression(text, 1)).toBeUndefined()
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
    expect(evaluateExpression(text, current, size)).toBe(expected)
  },
)

it.each(['50%', '%', '5%%2'])(
  'refuses %s without a size to take it of',
  text => {
    expect(evaluateExpression(text, 1)).toBeUndefined()
  },
)
