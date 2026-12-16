import { it, expect } from 'vitest'
import { delay, transform } from './builtin'
it.each([
  ['text.upper', 'alice', {}, 'ALICE'],
  ['text.lower', 'ALICE', {}, 'alice'],
  ['text.trim', ' alice ', {}, 'alice'],
  ['text.replace', 'a,a', { find: 'a', replaceWith: '$&' }, '$&,$&'],
  ['text.split', 'a,b', {}, ['a', 'b']],
  ['number.format', '1000.005', { format: '#,##0.00' }, '1,000.01'],
  ['date.format', '2026-01-02T17:00:00Z', { format: 'DD/MM/YYYY' }, '02/01/2026'],
  ['json.parse', '{"x":1}', {}, { x: 1 }],
  ['json.stringify', { x: 1 }, {}, '{"x":1}'],
])('formats %s', (name, value, fields, expected) => {
  expect(transform({ transform: name, value, ...Object(fields) })).toEqual(expected)
})
it('limits delays to seven days', () =>
  expect(() => delay({ unit: 'days', amount: 8 })).toThrow('seven days'))
