import type { Args, Operation, TrigloopClient } from '@trigloop/client'
type Property = Record<string, unknown>
const str = { type: 'string' },
  obj = { type: 'object', additionalProperties: true },
  num = { type: 'integer', minimum: 0 }
const page = { cursor: str, limit: num },
  id = { id: str }
function tool(
  name: string,
  operation: Operation,
  description: string,
  properties: Record<string, Property> = {},
  required: string[] = [],
) {
  return {
    name,
    operation,
    description,
    inputSchema: { type: 'object' as const, properties, required, additionalProperties: false },
  }
}
export const tools = [
  tool('health', 'health', 'Check the API version and integration count.'),
  tool('get_account', 'getAccount', 'Check which workspace and token scopes are available.'),
  tool('get_workspace', 'getWorkspace', 'Check whether activation requires a human decision.'),
  tool(
    'list_integrations',
    'listIntegrations',
    'Discover integration IDs before choosing a trigger or action.',
  ),
  tool(
    'get_integration',
    'getIntegration',
    'Inspect a manifest, visible operations, inputs and samples.',
    id,
    ['id'],
  ),
  tool(
    'validate_manifest',
    'validateManifest',
    'Check a draft integration. Correct the JSON pointer errors before installation.',
    { manifest: obj },
    ['manifest'],
  ),
  tool(
    'create_integration',
    'createIntegration',
    'Install a new integration or return an approval link to the human.',
    { manifest: obj },
    ['manifest'],
  ),
  tool(
    'list_connections',
    'listConnections',
    'Find available account IDs without viewing credentials.',
    { integrationId: str },
  ),
  tool(
    'request_connection',
    'createApproval',
    'Ask the human to connect or reconnect an account. Share the URL and poll get_approval. Never ask for credentials.',
    { integrationId: str, label: str, connectionId: str },
    ['integrationId'],
  ),
  tool(
    'test_connection',
    'testConnection',
    'Check that a saved connection works without reading its credentials.',
    id,
    ['id'],
  ),
  tool(
    'get_dynamic_options',
    'getDynamicOptions',
    'Fetch a page of choices using the operation key and current inputs.',
    { ...id, key: str, fieldKey: str, inputs: obj, connectionId: str, search: str, cursor: str },
    ['id', 'key', 'inputs'],
  ),
  tool(
    'get_dynamic_fields',
    'getDynamicFields',
    'Resolve the fields required for a dependent configuration.',
    { ...id, key: str, fieldKey: str, inputs: obj, connectionId: str },
    ['id', 'key', 'fieldKey', 'inputs'],
  ),
  tool('list_workflows', 'listWorkflows', 'List workflows and their latest status before editing.'),
  tool(
    'create_workflow',
    'createWorkflow',
    'Create a disabled draft. Pass the returned id to update_workflow.',
    { name: str },
    ['name'],
  ),
  tool('get_workflow', 'getWorkflow', 'Inspect the current definition and workflow version.', id, [
    'id',
  ]),
  tool(
    'update_workflow',
    'updateWorkflow',
    'Save a complete trigger and ordered steps in a disabled draft. Use template paths for earlier outputs.',
    { ...id, name: str, definition: obj },
    ['id', 'name', 'definition'],
  ),
  tool(
    'delete_workflow',
    'deleteWorkflow',
    'Permanently remove the workflow and its run history.',
    id,
    ['id'],
  ),
  tool(
    'test_trigger',
    'testTrigger',
    'Get the latest event, poll once, or simulate a schedule. Webhooks can wait up to 30 seconds.',
    { ...id, waitMs: num },
    ['id'],
  ),
  tool(
    'test_step',
    'testStep',
    'Exercise one saved step using earlier test data or samples. A write can change remote data.',
    { ...id, stepId: str },
    ['id', 'stepId'],
  ),
  tool(
    'enable_workflow',
    'enableWorkflow',
    'Request activation. Return any approval URL to the human before proceeding.',
    id,
    ['id'],
  ),
  tool(
    'disable_workflow',
    'disableWorkflow',
    'Stop new trigger events before changing a workflow.',
    id,
    ['id'],
  ),
  tool(
    'list_runs',
    'listRuns',
    'List recent runs of a workflow, optionally by status.',
    { ...id, ...page, status: str },
    ['id'],
  ),
  tool('get_run', 'getRun', 'Inspect redacted step attempts, errors and outputs for one run.', id, [
    'id',
  ]),
  tool(
    'replay_run',
    'replayRun',
    'Repeat an event with the current workflow. Writes can repeat.',
    id,
    ['id'],
  ),
  tool(
    'redrive_run',
    'redriveRun',
    'Resume a dead job at its checkpoint, without repeating completed steps.',
    id,
    ['id'],
  ),
  tool(
    'get_approval',
    'getApproval',
    'Poll for a human decision. Set wait to a maximum of 30 seconds.',
    { ...id, wait: num },
    ['id'],
  ),
  tool(
    'list_audit',
    'listAudit',
    'Review recent workspace activity, optionally filtered by actor.',
    { ...page, actor: str },
  ),
  tool(
    'list_actions',
    'listActions',
    'List callable integration actions and available connection IDs.',
  ),
  tool(
    'get_manifest_schema',
    'getManifestSchema',
    'Get the v1 JSON Schema for integration authors.',
  ),
  tool(
    'get_manifest_spec',
    'getManifestSpec',
    'Read the authoring contract before drafting a manifest.',
  ),
  tool('get_openapi', 'getOpenApi', 'Inspect the REST contract and operation IDs.'),
]
export const platformOps = new Set<Operation>([...tools.map((t) => t.operation), 'runAction'])
// These routes require a signed-in person, browser redirects, or a non-JSON transport.
export const exceptions: Partial<Record<Operation, string>> = {
  sendMcpMessage: 'transport endpoint',
  agentGuide: 'public discovery document',
  signup: 'account bootstrap',
  login: 'session credentials',
  logout: 'browser session',
  startOAuth: 'browser redirect',
  finishOAuth: 'provider redirect',
  createToken: 'one-time credential',
  listTokens: 'human token management',
  revokeToken: 'human token management',
  createConnection: 'human credential form',
  updateConnection: 'human credential form',
  deleteConnection: 'account management',
  testCredentials: 'unsaved credentials',
  decideApproval: 'human confirmation',
  updateWorkspace: 'owner permission',
  getIntegrationIcon: 'binary icon',
  uploadFile: 'multipart upload',
  downloadFile: 'binary file',
  receiveWebhook: 'external ingress',
  receiveWebhookPut: 'external ingress',
  webhookChallenge: 'provider handshake',
}
export async function invoke(client: TrigloopClient, name: string, args: Args) {
  const entry = tools.find((t) => t.name === name)
  if (entry) {
    if (name === 'request_connection')
      return client.invoke('createApproval', {
        kind: args.connectionId ? 'connection.reconnect' : 'connection.create',
        payload: args,
      })
    const values = { ...args }
    if ('id' in entry.inputSchema.properties && !values.id) {
      for (const alias of ['workflowId', 'runId', 'approvalId', 'integrationId', 'connectionId'])
        if (values[alias]) {
          values.id = values[alias]
          delete values[alias]
          break
        }
    }
    return client.invoke(entry.operation, values)
  }
  const action = (await listActions(client)).find((a) => a.name === name)
  if (!action) throw Error('Unknown tool')
  const { connectionId, ...inputs } = args
  return client.invoke('runAction', {
    integrationId: action.integrationId,
    operationKey: action.operationKey,
    inputs,
    connectionId: connectionId ?? action.defaultConnectionId,
  })
}
type Action = {
  integrationId: string
  operationKey: string
  name: string
  description: string
  inputSchema: Args
  annotations: Args
  defaultConnectionId?: string
}
export async function listActions(client: TrigloopClient) {
  return (await client.call('listActions')) as Action[]
}
