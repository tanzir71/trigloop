import { expect, test } from 'vitest'
import { readdirSync, readFileSync } from 'node:fs'
test('each manifest lives under its own id', () => {
  const dirs = readdirSync('integrations', { withFileTypes: true }).filter((d) => d.isDirectory())
  expect(dirs.length).toBeGreaterThanOrEqual(8)
  for (const { name } of dirs)
    expect(JSON.parse(readFileSync('integrations/' + name + '/manifest.json', 'utf8')).id).toBe(
      name,
    )
})
