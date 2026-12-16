import { expect, test } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { controls, mock } from './helpers'

test('build, map, run and replay the demo from the production UI', async ({ page }) => {
  const { click, label, configure, done, signup, create, enable, send } = controls(page)
  await signup()
  const url = await create('Webhook demo')
  await configure('Filter', 'Only continue if…')
  await click('Add condition')
  await click('Insert token')
  await click('trigger.body.email')
  await label('Operator').selectOption('endsWith')
  await label('Compare with').fill('@example.com')
  await done()
  await configure('Formatter', 'Transform')
  await page
    .getByLabel(/^Transform/)
    .first()
    .selectOption('text.upper')
  await click('Insert token')
  await click('trigger.body.name')
  await done()
  await configure('HTTP Request', 'Make a request')
  await page
    .getByLabel(/^URL/)
    .first()
    .fill(mock + '/echo')
  await label('JSON body').fill(
    JSON.stringify({ name: '{{steps.s2.output.value}}', email: '{{trigger.body.email}}' }),
  )
  await done()
  await enable()
  await send(url, { name: 'Ada Lovelace', email: 'ada@example.com' })
  await page.getByText('Make a request', { exact: true }).click()
  await expect(
    page
      .locator('details[open] > .tl-stack')
      .getByText(/ADA LOVELACE/)
      .filter({ visible: true })
      .nth(1),
  ).toBeVisible()
  await click('Replay')
  await page.getByRole('dialog').getByRole('button', { name: 'Replay' }).click()
  await expect(page.getByText('Original run')).toBeVisible()
  await expect(page.getByText('success', { exact: true }).first()).toBeVisible()
})
function sources() {
  const git = (...args: string[]) =>
    execFileSync('git', [...args, '--', 'apps', 'packages'], {
      maxBuffer: 32 * 1024 * 1024,
      windowsHide: true,
    })
  return createHash('sha256')
    .update(git('diff', '--binary', 'HEAD'))
    .update(git('status', '--porcelain', '--untracked-files=all'))
    .digest('hex')
}
test('a new integration requires only a manifest, including auth, editor and run output', async ({
  page,
}) => {
  const before = sources()
  const { click, configure, done, signup, create, enable, send } = controls(page)
  await signup()
  await page.goto('/integrations')
  await page.getByRole('link', { name: /Notely/ }).click()
  await click('Connect')
  await page.getByLabel(/^Notes server/).fill(mock)
  await page.getByLabel(/^Notes key/).fill('test-key')
  await click('Test connection')
  await expect(page.getByText('Connection verified')).toBeVisible()
  await click('Save connection')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  const url = await create('Send a note')
  await configure('Notely', 'Save note', false, 'Notely')
  await page.getByLabel(/^Note text/).fill('Observation from {{trigger.body.name}}')
  await done()
  await enable()
  await send(url, { name: 'Grace' })
  await page.getByText('Save note', { exact: true }).click()
  await expect(
    page
      .getByText(/Observation from Grace/)
      .filter({ visible: true })
      .nth(1),
  ).toBeVisible()
  await expect(page.locator('body')).not.toContainText('test-key')
  expect(sources()).toBe(before)
})
