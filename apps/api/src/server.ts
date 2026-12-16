import { join } from 'node:path'
import { existsSync } from 'node:fs'
import staticFiles from '@fastify/static'
import Fastify from 'fastify'
import cookie from '@fastify/cookie'
import multipart from '@fastify/multipart'
import swagger from '@fastify/swagger'
import {
  validatorCompiler,
  serializerCompiler,
  jsonSchemaTransform,
  type ZodTypeProvider,
} from 'fastify-type-provider-zod'
import { ZodError } from 'zod'
import { IntegrationRegistry } from '@trigloop/schema/registry'
import { manifestJsonSchema, issues } from '@trigloop/schema'
import { root, loadConfig, Store } from '@trigloop/db'
import { ApiError, meta } from './context'
import { mcpRoutes } from './mcp'
import { agentActions } from './agent-actions'
import { approvalRoutes } from './approvals'
import { managementRoutes } from './management'
import { oauthRoutes } from './oauth'
import { auth } from './auth'
import { integrationRoutes } from './integrations'
import { connectionRoutes } from './connections'
import { HttpFailure } from '@trigloop/engine'
import { triggerRoutes } from './triggers'
import { runRoutes, TestOutputs } from './runs'
import { workflowRoutes } from './workflows'

export async function createServer(config = loadConfig()) {
  const registry = IntegrationRegistry.loadFromDir(
    config.INTEGRATIONS_DIR,
    config.NODE_ENV === 'production',
  )
  const store = new Store(config)
  const app = Fastify({
    logger: false,
    exposeHeadRoutes: false,
    bodyLimit: 1024 * 1024,
  }).withTypeProvider<ZodTypeProvider>()
  app.addHook('onClose', async () => store.close())
  app.setValidatorCompiler(validatorCompiler)
  app.setSerializerCompiler(serializerCompiler)
  await app.register(cookie, { secret: config.SESSION_SECRET })
  await app.register(multipart, { limits: { fileSize: 10485760, files: 1 } })
  await app.register(swagger, {
    openapi: {
      openapi: '3.1.0',
      info: { title: 'Trigloop', version: '0.1.0' },
      components: { securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer' } } },
    },
    transform: jsonSchemaTransform,
  })
  app.setErrorHandler((e, _req, res) => {
    if (e instanceof HttpFailure)
      return res
        .code(e.status === 409 ? 409 : 400)
        .send({ error: { code: 'INTEGRATION_ERROR', message: e.message } })
    if (e instanceof ApiError)
      return res
        .code(e.status)
        .send({ error: { code: e.code, message: e.message, details: e.details } })
    const reported = e as { validation?: unknown; statusCode?: number }
    if (
      e instanceof ZodError ||
      reported.validation ||
      (reported.statusCode && reported.statusCode < 500)
    )
      return res.code(reported.statusCode ?? 400).send({
        error: {
          code: 'VALIDATION',
          message: 'Invalid request',
          details: e instanceof ZodError ? issues(e) : undefined,
        },
      })
    return res
      .code(500)
      .send({ error: { code: 'INTERNAL', message: 'Request could not be completed' } })
  })
  const ctx = { app, store, registry }
  auth(ctx)
  oauthRoutes(ctx)
  app.get(
    '/api/health',
    { schema: meta('health', 'Check the API and integration count', 'public') },
    () => ({ ok: true, version: '0.1.0', integrations: registry.list().length }),
  )
  app.get(
    '/api/openapi.json',
    { schema: meta('getOpenApi', 'Get the generated OpenAPI document') },
    () => app.swagger(),
  )
  app.get(
    '/api/schema/manifest.json',
    { schema: meta('getManifestSchema', 'Get the v1 manifest JSON Schema') },
    () => manifestJsonSchema(),
  )
  integrationRoutes(ctx)
  connectionRoutes(ctx)
  workflowRoutes(ctx)
  agentActions(ctx)
  mcpRoutes(ctx)
  approvalRoutes(ctx)
  managementRoutes(ctx)
  const tests = new TestOutputs()
  runRoutes(ctx, tests)
  await triggerRoutes(ctx, tests)
  const web = join(root, 'apps/web/dist')
  if (config.NODE_ENV === 'production' && existsSync(join(web, 'index.html'))) {
    await app.register(staticFiles, { root: web, serve: false })
    app.setNotFoundHandler((req, res) => {
      const path = req.url.split('?')[0]
      if (req.method !== 'GET' || /^\/(api|hooks|oauth|mcp)(\/|$)/.test(path))
        return res.code(404).send({ error: { code: 'NOT_FOUND', message: 'Not found' } })
      if (/^\/assets\/[\w.-]+$/.test(path) || path === '/mark.svg')
        return res.sendFile(path.slice(1))
      return res.header('Cache-Control', 'no-cache').sendFile('index.html')
    })
  }
  if (config.NODE_ENV === 'development') {
    // The API owns public links, while Vite serves the approval and OAuth return screens.
    app.setNotFoundHandler((req, res) => {
      if (req.method === 'GET' && /^\/(approve|connections|workflows)(\/|\?|$)/.test(req.url))
        return res.redirect('http://localhost:5173' + req.url)
      return res.code(404).send({ error: { code: 'NOT_FOUND', message: 'Not found' } })
    })
  }
  await app.ready()
  return ctx
}
