import { test, expect, type APIRequestContext } from '@playwright/test'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { z } from 'zod'
import { controls, mock } from './helpers'
import { WorkflowDefinitionSchema } from '@trigloop/schema'
const demo = WorkflowDefinitionSchema.parse(JSON.parse(readFileSync('fixtures/demo.json', 'utf8')))

const base = 'http://localhost:46101'
const data = z.record(z.unknown())
async function token(req: APIRequestContext) {
  const response = await req.post('/api/tokens', { data: { name: 'Local agent' } })
  return String((await response.json()).token)
}
test('an MCP client builds, tests and submits changes to a human browser for approval', async ({
  page,
}) => {
  const { signup, click } = controls(page)
  await signup()
  const request = page.request
  const secret = await token(request)
  const client = new Client({ name: 'offline-test', version: '1' })
  const transport = new StreamableHTTPClientTransport(new URL(base + '/mcp'), {
    requestInit: { headers: { Authorization: 'Bearer ' + secret } },
  })
  await client.connect(transport)
  const safe = (obj: unknown) => {
    expect(JSON.stringify(obj)).not.toContain('test-key')
    expect(JSON.stringify(obj)).not.toContain(secret)
  }
  async function call(name: string, args: Record<string, unknown> = {}) {
    const result = await client.callTool({ name, arguments: args })
    safe(result)
    expect(result.isError, JSON.stringify(result.content).slice(0, 200)).toBeFalsy()
    return data.parse(result.structuredContent)
  }
  try {
    const listed = await client.listTools()
    safe(listed)
    expect(listed.tools.map((t) => t.name)).toContain('test_step')
    expect((await client.listPrompts()).prompts).toHaveLength(2)
    expect((await client.listResources()).resources.length).toBeGreaterThan(2)
    safe(await client.readResource({ uri: 'trigloop://integrations/mockcrm' }))
    expect((await call('list_integrations')).items).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: 'mockcrm' })]),
    )
    const draft = await call('create_workflow', { name: 'Agent demo' })
    const definition = JSON.parse(
      JSON.stringify(demo).replace('http://127.0.0.1:4100', mock),
    ) as typeof demo
    await call('update_workflow', { id: draft.id, name: 'Agent demo', definition })
    for (const step of definition.steps)
      expect((await call('test_step', { id: draft.id, stepId: step.id })).status).toBe('success')
    const approval = await call('request_connection', {
      integrationId: 'mockcrm',
      label: 'Local CRM',
    })
    await page.goto(String(approval.approveUrl))
    await page.getByLabel(/^Base URL/).fill(mock)
    await page.getByLabel(/^API key/).fill('test-key')
    await click('Test connection')
    await expect(page.getByText('Connection verified')).toBeVisible()
    await click('Save connection')
    await expect(page.getByText('approved', { exact: true })).toBeVisible()
    const approved = await call('get_approval', { id: approval.id })
    expect(approved.status).toBe('approved')
    await call('list_connections')
    const tools = await client.listTools()
    safe(tools)
    expect(tools.tools.map((t) => t.name)).toContain('mockcrm__create_contact')
    const contact = await call('mockcrm__create_contact', { name: 'Ada', email: 'ada@example.org' })
    const removal = await call('mockcrm__delete_contact', {
      contactId: data.parse(contact.output).id,
    })
    expect(removal.status).toBe('pending')
    const enable = await call('enable_workflow', { id: draft.id })
    await page.goto(String(enable.approveUrl))
    await click('Approve')
    await expect(page.getByText('approved', { exact: true })).toBeVisible()
    const workflow = await (await request.get('/api/workflows/' + draft.id)).json()
    const event = await (
      await request.post(workflow.webhookUrl, { data: { name: 'Ada', email: 'ada@example.com' } })
    ).json()
    await expect
      .poll(async () => (await call('get_run', { id: event.runId })).status)
      .toBe('success')
    await page.goto('/runs/' + event.runId)
    await expect(page.getByText('success', { exact: true }).first()).toBeVisible()
    const manifest = {
      ...JSON.parse(readFileSync('fixtures/new-integration/manifest.json', 'utf8')),
      id: 'agentnotes',
      name: 'Agent notes',
      auth: { type: 'none' },
      baseUrl: mock,
    }
    const broken = await call('validate_manifest', { manifest: { ...manifest, id: 'Bad ID' } })
    expect(broken.errors).toEqual(
      expect.arrayContaining([expect.objectContaining({ pointer: '/id' })]),
    )
    expect((await call('validate_manifest', { manifest })).valid).toBe(true)
    const install = await call('create_integration', { manifest })
    await page.goto(String(install.approveUrl))
    await click('Approve')
    await expect(page.getByText('approved', { exact: true })).toBeVisible()
    expect((await client.listTools()).tools.map((t) => t.name)).toContain('agentnotes__save_note')
    expect((await call('agentnotes__save_note', { content: 'A note' })).output).toMatchObject({
      content: 'A note',
    })
    const audit = await call('list_audit')
    expect(audit.items).toEqual(
      expect.arrayContaining([expect.objectContaining({ action: 'enableWorkflow' })]),
    )
  } finally {
    await client.close()
  }
})
test('bundled CLI and stdio use the same API without disclosing credentials', async ({ page }) => {
  await controls(page).signup()
  const secret = await token(page.request)
  const env = { ...process.env, TRIGLOOP_URL: base, TRIGLOOP_TOKEN: secret }
  function cli(...args: string[]) {
    const text = execFileSync(process.execPath, ['apps/cli/dist/index.js', ...args, '--json'], {
      env,
      encoding: 'utf8',
      windowsHide: true,
    })
    expect(text).not.toContain(secret)
    expect(text).not.toContain('test-key')
    return data.parse(JSON.parse(text))
  }
  expect(cli('doctor').server).toMatchObject({ ok: true })
  cli('integrations', 'get', 'mockcrm')
  const file = test.info().outputPath('demo.json')
  writeFileSync(file, JSON.stringify(demo).replace('http://127.0.0.1:4100', mock))
  const created = cli('workflows', 'apply', file)
  const run = cli('workflows', 'test', String(created.id))
  expect(run.steps).toHaveLength(3)
  expect(JSON.stringify(run.steps)).not.toContain('failed')
  const client = new Client({ name: 'offline-stdio', version: '1' })
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ['packages/mcp/dist/bin.js', '--url', base],
    env: { TRIGLOOP_TOKEN: secret },
  })
  await client.connect(transport)
  try {
    const result = await client.callTool({ name: 'list_workflows' })
    expect(result.isError).toBeFalsy()
    expect(JSON.stringify(result.content)).toContain(created.id)
  } finally {
    await client.close()
  }
})
