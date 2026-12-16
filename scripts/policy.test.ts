import { test, expect } from 'vitest'
import { checkSource, checkRepo } from './policy'
test('rejects bespoke literals, raw controls, headless imports and oversized routes', () => {
  const ids = new Set(['sample', 'sample.write'])
  const source =
    "import {Dialog} from '@radix-ui/react-dialog'\nconst x='sample'\nconst y=\x60sample.write\x60\nconst control=<button />" +
    '\n// line'.repeat(250)
  expect(checkSource('apps/web/src/routes/Bad.tsx', source, ids)).toHaveLength(5)
  expect(checkSource('apps/site/src/index.astro', '<textarea />', ids)).toHaveLength(1)
  expect(checkSource('packages/ui/src/test.test.tsx', source, ids)).toEqual([])
  expect(checkRepo()).toEqual([])
})
