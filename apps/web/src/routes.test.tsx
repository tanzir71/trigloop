// @vitest-environment jsdom
import { beforeAll, afterAll, afterEach, it, expect, vi } from 'vitest'
import { screen, render, cleanup, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { setupServer } from 'msw/node'
import { http, HttpResponse } from 'msw'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { galleryApi } from './gallery/load-manifests'
import { Catalog } from './routes/Catalog'
import { ConnectionDialog } from './connections/ConnectionDialog'
import { Editor } from './routes/Editor'
import { RunPage } from './routes/Runs'
const manifests = galleryApi.list()
const summary = manifests.map((m) => ({
  ...m,
  authType: m.auth.type,
  actionCount: m.actions.length,
  triggerCount: m.triggers.length,
}))
const workflow = {
  id: 'w',
  version: 1,
  name: 'Demo',
  enabled: false,
  updatedAt: 1,
  definition: {
    version: 1,
    trigger: { id: 'trigger', integrationId: 'core.webhook', operationKey: 'catch', inputs: {} },
    steps: [],
  },
}
const saved = vi.fn(),
  connected = vi.fn()
const server = setupServer(
  http.get('*/api/integrations', () => HttpResponse.json(summary)),
  http.get('*/api/integrations/:id', ({ params }) =>
    HttpResponse.json(manifests.find((m) => m.id === params.id)),
  ),
  http.get('*/api/connections', () => HttpResponse.json([])),
  http.post('*/api/connections/test', () =>
    HttpResponse.json({ ok: true, message: 'Connection verified' }),
  ),
  http.post('*/api/connections', async ({ request }) => {
    connected(await request.json())
    return HttpResponse.json({ id: 'new' })
  }),
  http.get('*/api/workflows/w', () => HttpResponse.json(workflow)),
  http.put('*/api/workflows/w', async ({ request }) => {
    const body = await request.json()
    saved(body)
    return HttpResponse.json({ ...workflow, ...Object(body) })
  }),
  http.get('*/api/runs/r', () =>
    HttpResponse.json({
      id: 'r',
      workflowId: 'w',
      workflowVersion: 3,
      createdAt: 101,
      canRedrive: false,
      definition: workflow.definition,
      status: 'failed',
      startedAt: 123,
      finishedAt: 456,
      trigger: {},
      steps: [
        {
          id: 'entry',
          stepId: 's1',
          integrationId: 'core.http',
          operationKey: 'request',
          attempt: 2,
          startedAt: 345,
          finishedAt: 456,
          status: 'failed',
          input: {},
          error: { message: 'Service unavailable' },
        },
      ],
    }),
  ),
)
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
afterAll(() => server.close())
afterEach(() => {
  cleanup()
  server.resetHandlers()
})
function mount(children: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  render(<QueryClientProvider client={client}>{children}</QueryClientProvider>)
  const user = userEvent.setup()
  return {
    user,
    click: async (name: string) => user.click(await screen.findByRole('button', { name })),
  }
}
it('filters the integration catalog from API summaries', async () => {
  const { user } = mount(<Catalog />)
  await screen.findByRole('heading', { name: 'Formatter' })
  await user.type(screen.getByRole('searchbox'), 'webhooks')
  expect(screen.queryByRole('heading', { name: 'Formatter' })).toBeNull()
  expect(screen.getByRole('heading', { name: 'Webhooks' })).toBeTruthy()
})
it('renders the authentication manifest, tests credentials, and saves one connection', async () => {
  const close = vi.fn()
  const { user, click } = mount(<ConnectionDialog integrationId="mockcrm" close={close} />)
  await user.type(await screen.findByLabelText(/^API key/), 'test-key')
  await click('Test connection')
  await screen.findByText('Connection verified')
  await click('Save connection')
  await waitFor(() => expect(close).toHaveBeenCalledOnce())
  expect(connected).toHaveBeenCalledWith(
    expect.objectContaining({
      integrationId: 'mockcrm',
      values: expect.objectContaining({ apiKey: 'test-key' }),
    }),
  )
})
it('adds an action, inserts a token, and saves the configuration after the debounce', async () => {
  const { user, click } = mount(<Editor id="w" />)
  await click('Add step')
  await user.click(screen.getByRole('combobox', { name: 'Integration' }))
  await user.click(await screen.findByRole('option', { name: 'Formatter' }))
  await user.click(await screen.findByRole('combobox', { name: 'Action' }))
  await user.click(await screen.findByRole('option', { name: 'Transform' }))
  await click('Continue')
  await user.selectOptions(await screen.findByRole('combobox', { name: /Transform/ }), 'text.upper')
  await click('Insert token')
  await click('trigger.body.name')
  await click('Done')
  await waitFor(
    () =>
      expect(saved).toHaveBeenCalledWith(
        expect.objectContaining({
          definition: expect.objectContaining({
            steps: [
              expect.objectContaining({
                inputs: { value: '{{trigger.body.name}}', transform: 'text.upper' },
              }),
            ],
          }),
        }),
      ),
    { timeout: 3500 },
  )
})
it('expands failed attempts and shows the recorded error', async () => {
  mount(<RunPage id="r" />)
  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toContain('Service unavailable')
})
