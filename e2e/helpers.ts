import { expect, type Page } from '@playwright/test'
import { randomUUID } from 'node:crypto'
export const mock = 'http://127.0.0.1:46102'
export function controls(page: Page) {
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const click = async (name: string) => button(name).click()
  const label = (name: string) => page.getByLabel(name, { exact: true })
  async function choose(name: string, option: string) {
    await label(name).click()
    await page.getByRole('option', { name: option, exact: true }).click()
  }
  async function configure(
    integration: string,
    operation: string,
    trigger = false,
    connection?: string,
  ) {
    await click(trigger ? 'Set up' : 'Add step')
    await choose('Integration', integration)
    await choose(trigger ? 'Trigger' : 'Action', operation)
    if (connection) await label('Connection').selectOption({ label: connection })
    await click('Continue')
  }
  async function done() {
    await click('Done')
    await page.getByRole('dialog').waitFor({ state: 'detached' })
  }
  async function signup() {
    await page.goto('/signup')
    await page.getByLabel(/^Email/).fill(randomUUID() + '@example.org')
    await page.getByLabel(/^Password/).fill(randomUUID())
    await click('Create account')
    await expect(page.getByRole('heading', { name: 'Workflows' })).toBeVisible()
  }
  async function create(name: string) {
    await page.goto('/workflows')
    await click('New workflow')
    await label('Workflow name').fill(name)
    await click('Create workflow')
    await configure('Webhooks', 'Catch hook', true)
    const url = await label('Webhook URL').inputValue()
    await done()
    return url
  }
  async function enable() {
    await page.getByText('Saved', { exact: true }).waitFor()
    await page.getByRole('switch', { name: 'Enable workflow' }).click()
    await page.getByText('Enabled', { exact: true }).waitFor()
  }
  async function send(url: string, data: object) {
    const response = await page.request.post(url, { data })
    expect(response.ok()).toBe(true)
    const { runId } = await response.json()
    await click('Run history')
    await page.getByRole('link', { name: runId.slice(-8) }).click()
    await expect(page.getByText('success', { exact: true }).first()).toBeVisible()
  }
  return { button, click, label, configure, done, signup, create, enable, send }
}
