#!/usr/bin/env node
import { Command } from 'commander'
import { readFileSync, existsSync, writeFileSync, mkdirSync, chmodSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, dirname } from 'node:path'
import { z } from 'zod'
import { TrigloopClient, ApiFailure, type Args } from '@trigloop/client'
import { serveStdio, invoke } from '@trigloop/mcp'
const saved = z.object({ url: z.string().url(), token: z.string().startsWith('tl_') })
const config = process.env.TRIGLOOP_CONFIG ?? join(homedir(), '.config', 'trigloop', 'config.json')
const program = new Command()
  .name('trigloop')
  .description('Manage workflows through the Trigloop API')
  .option('--url <url>', 'API origin')
  .option('--token <token>', 'Bearer token, preferably supplied via TRIGLOOP_TOKEN')
  .option('--json', 'Print machine-readable JSON')
const read = (file: string): unknown => JSON.parse(readFileSync(file, 'utf8'))
function credentials() {
  const flags = program.opts()
  const local = existsSync(config) ? saved.parse(read(config)) : undefined
  const auth = saved.safeParse({
    url: flags.url ?? process.env.TRIGLOOP_URL ?? local?.url ?? 'http://localhost:4000',
    token: flags.token ?? process.env.TRIGLOOP_TOKEN ?? local?.token,
  })
  if (!auth.success) throw Error('Set TRIGLOOP_URL and TRIGLOOP_TOKEN or run trigloop login.')
  const url = new URL(auth.data.url)
  if (
    url.protocol !== 'https:' &&
    !(url.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname))
  )
    throw Error('Use HTTPS outside localhost.')
  return { ...auth.data, url: url.origin }
}
function client() {
  const { url, token } = credentials()
  return new TrigloopClient(url, token)
}
function print(value: unknown) {
  process.stdout.write(JSON.stringify(value, null, program.opts().json ? undefined : 2) + '\n')
}
const call = async (tool: string, input: Args = {}) => print(await invoke(client(), tool, input))
program
  .command('login')
  .description('Verify and save credentials locally')
  .action(async () => {
    const data = credentials()
    const account = await client().call('getAccount')
    mkdirSync(dirname(config), { recursive: true, mode: 0o700 })
    writeFileSync(config, JSON.stringify(data), { mode: 0o600 })
    chmodSync(config, 0o600)
    print({ url: data.url, account })
  })
program
  .command('doctor')
  .description('Check version, identity and scopes')
  .action(async () => {
    const c = client(),
      [server, account] = await Promise.all([c.call('health'), c.call('getAccount')])
    print({ server, account })
  })
const integration = program.command('integrations')
integration.command('ls').action(() => call('list_integrations'))
integration.command('get <id>').action((id: string) => call('get_integration', { id }))
integration
  .command('validate <file>')
  .action((file: string) => call('validate_manifest', { manifest: read(file) }))
integration
  .command('install <file>')
  .action((file: string) => call('create_integration', { manifest: read(file) }))
const workflows = program.command('workflows')
workflows.command('ls').action(() => call('list_workflows'))
workflows.command('get <id>').action((id: string) => call('get_workflow', { id }))
workflows.command('apply <file>').action(async (file: string) => {
  const doc = z.record(z.unknown()).parse(read(file))
  const c = client(),
    name = String(doc.name ?? 'Imported workflow')
  const id = doc.id ?? ((await c.call('createWorkflow', { name })) as { id: string }).id
  print(await c.invoke('updateWorkflow', { id, name, definition: doc.definition ?? doc }))
})
for (const command of ['enable', 'disable'])
  workflows.command(command + ' <id>').action((id: string) => call(command + '_workflow', { id }))
workflows
  .command('test <id>')
  .description('Run each configured step using samples. Writes may have side effects.')
  .action(async (id: string) => {
    const c = client()
    const workflow = (await c.call('getWorkflow', { id })) as {
      definition: { steps: { id: string }[] }
    }
    const steps: unknown[] = []
    for (const step of workflow.definition.steps) {
      const result = (await c.call('testStep', { id, stepId: step.id })) as Args
      steps.push(result)
      if (result.status !== 'success') break
    }
    print({ id, steps })
  })
const runs = program.command('runs')
runs.command('ls <workflowId>').action((id: string) => call('list_runs', { id }))
for (const command of ['get', 'replay', 'redrive'])
  runs.command(command + ' <id>').action((id: string) => call(command + '_run', { id }))
program
  .command('tool <name> [input]')
  .description('Run any available tool with a JSON object')
  .action((name: string, input?: string) =>
    call(name, input ? z.record(z.unknown()).parse(JSON.parse(input)) : {}),
  )
program
  .command('mcp')
  .description('Run the MCP transport on stdio')
  .action(async () => {
    const { url, token } = credentials()
    await serveStdio(url, token)
  })
try {
  await program.parseAsync()
} catch (err) {
  const message =
    err instanceof ApiFailure
      ? err.message
      : err instanceof Error && /^(Set TRIGLOOP_URL|Use HTTPS)/.test(err.message)
        ? err.message
        : 'Command failed. Check the API URL, credentials and input file.'
  process.stderr.write(
    JSON.stringify({ error: message, status: err instanceof ApiFailure ? err.status : undefined }) +
      '\n',
  )
  process.exitCode = 1
}
