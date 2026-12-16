import { test, expect } from 'vitest'
import { resolveTemplates as resolve, listTokenPaths, parseTemplate } from './index'
const scope = { trigger: { body: { items: [{ 'key with space': 42 }], name: ' Ada ' } } }
test('whole values keep their type and deep interpolation records missing data', () => {
  const warnings: string[] = []
  expect(
    resolve(
      [
        '{{trigger.body.items[0]["key with space"]}}',
        { a: '{{ trigger.body }}', b: 'x{{trigger.no}}' },
      ],
      scope,
      warnings,
    ),
  ).toEqual([42, { a: scope.trigger.body, b: 'x' }])
  expect(warnings).toEqual(['Unresolved token: trigger.no'])
  expect(resolve({ a: '{{absent}}', b: '', c: '{{empty}}' }, { empty: '' }, [], true)).toEqual({
    b: '',
  })
  for (const path of listTokenPaths(scope)) expect(resolve('{{' + path + '}}', scope)).toBeDefined()
})
test.each([
  ['trigger.body.name | trim | upper', 'ADA'],
  ['trigger.body.name | lower', ' ada '],
  ['trigger.body.items | json', JSON.stringify(scope.trigger.body.items)],
  ['none | default:"x|y"', 'x|y'],
  ['trigger.body.name | urlencode', '%20Ada%20'],
  ['none | default:"2021-10-11" | date:"DD.MM.YYYY"', '11.10.2021'],
  ['none | default:"31" | number', 31],
])('%s', (path, value) => expect(resolve('{{' + path + '}}', scope)).toEqual(value))
test.each([
  '__proto__.x',
  'a.constructor',
  'a["prototype"]',
  'x()',
  'a+b',
  'x | eval',
  'x | constructor',
  'x | upper:1',
  'a[abc]',
  'a[0]junk',
  'x |',
])('rejects %s', (p) => expect(() => parseTemplate('{{' + p + '}}')).toThrow())
