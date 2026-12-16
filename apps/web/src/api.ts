import { useQuery, useQueries } from '@tanstack/react-query'
import { z } from 'zod'
import { StepRefSchema, type IntegrationManifest } from '@trigloop/schema'
const value = z.record(z.unknown())
const summary = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  category: z.string(),
  icon: z.string().optional(),
  brandColor: z.string().optional(),
  triggerCount: z.number(),
  actionCount: z.number(),
  authType: z.string(),
})
const connection = z.object({
  id: z.string(),
  label: z.string(),
  integrationId: z.string(),
  status: z.string(),
  values: value,
  lastTestedAt: z.number().nullable(),
})
const definition = z.object({
  version: z.literal(1),
  trigger: StepRefSchema.extend({ id: z.literal('trigger') }).optional(),
  steps: z.array(StepRefSchema.extend({ id: z.string() })),
})
const workflow = z.object({
  id: z.string(),
  version: z.number(),
  name: z.string(),
  enabled: z.boolean(),
  definition,
  webhookUrl: z.string().optional(),
  lastRun: z.string().optional(),
  updatedAt: z.number(),
})
const attempt = z.object({
  id: z.string(),
  stepId: z.string(),
  operationKey: z.string(),
  integrationId: z.string(),
  attempt: z.number(),
  status: z.string(),
  input: z.unknown(),
  output: z.unknown(),
  raw: z.unknown(),
  error: z.object({ message: z.string() }).nullish(),
  warnings: z.array(z.string()).nullish(),
  startedAt: z.number(),
  finishedAt: z.number().nullable(),
})
const run = z.object({
  id: z.string(),
  workflowId: z.string(),
  workflowVersion: z.number(),
  status: z.string(),
  createdAt: z.number(),
  startedAt: z.number().nullable(),
  finishedAt: z.number().nullable(),
  error: z.object({ message: z.string() }).nullish(),
  replayOf: z.string().nullish(),
})
export const runDetail = run.extend({
  definition,
  steps: z.array(attempt),
  trigger: z.unknown(),
  canRedrive: z.boolean(),
})
export const runList = z.object({ items: z.array(run), nextCursor: z.string().optional() })
export type Summary = z.infer<typeof summary>
export type Connection = z.infer<typeof connection>
export type Workflow = z.infer<typeof workflow>
export type Step = Workflow['definition']['steps'][number]
export type Run = z.infer<typeof run>
export type RunDetail = z.infer<typeof runDetail>

export class RequestError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message)
  }
}
export async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const response = await fetch(new URL('/api' + path, window.location.origin), {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    const detail = data?.error?.details?.[0]
    const hint = detail
      ? [detail.path?.join('.') ?? detail.pointer, detail.message].filter(Boolean).join(' · ')
      : ''
    throw new RequestError(
      response.status,
      [data?.error?.message ?? 'Request failed', hint].filter(Boolean).join(' — '),
    )
  }
  return data
}
export function useData<T>(path: string, interval?: number | false, enabled = true) {
  return useQuery({
    queryKey: [path],
    queryFn: () => api<T>(path),
    enabled,
    refetchInterval: interval,
  })
}
function useList<T extends z.ZodTypeAny>(path: string, schema: T, interval?: number) {
  return useQuery({
    queryKey: [path],
    queryFn: async () => z.array(schema).parse(await api(path)) as z.infer<T>[],
    refetchInterval: interval,
  })
}
export const useCatalog = () => useList('/integrations', summary)
export const useConnections = () => useList('/connections', connection)
export const useWorkflows = () => useList('/workflows', workflow, 10000)
export const useIntegration = (id: string) =>
  useData<IntegrationManifest>('/integrations/' + id, false, !!id)
export function useManifests(ids: string[]) {
  const results = useQueries({
    queries: [...new Set(ids.filter(Boolean))].map((id) => ({
      queryKey: ['/integrations/' + id],
      queryFn: () => api<IntegrationManifest>('/integrations/' + id),
      staleTime: 60000,
    })),
  })
  const map = new Map(results.flatMap(({ data }) => (data ? [[data.id, data] as const] : [])))
  function getOperation(id: string, key: string) {
    const m = map.get(id)
    return m && [...m.triggers, ...m.actions].find((op) => op.key === key)
  }
  return {
    map,
    getOperation,
    error: results.find((r) => r.error)?.error,
    loading: results.some((r) => r.isLoading),
  }
}
export function icon(m: Pick<Summary, 'id' | 'icon' | 'name' | 'brandColor'>) {
  return {
    name: m.name,
    icon: m.icon && !m.icon.startsWith('lucide:') ? '/api/integrations/' + m.id + '/icon' : m.icon,
    brandColor: m.brandColor,
  }
}
export const choices = (list: { id: string; name: string }[]) =>
  list.map((m) => ({ value: m.id, label: m.name }))
export const go = (path: string) => window.location.assign(path)
