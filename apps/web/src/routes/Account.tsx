import { useState, useEffect, type ReactNode } from 'react'
import { SchemaForm } from '@trigloop/schema-form'
import type { FieldSpec, Values } from '@trigloop/schema'
import { Logo, Card, CardBody, Stack, PageHeader, Button, Spinner, Inline } from '@trigloop/ui'
import { api, go, useData, RequestError } from '../api'
import { Pending, useTask } from '../shared'

const fields: FieldSpec[] = [
  {
    key: 'email',
    label: 'Email',
    type: 'string',
    placeholder: 'you@example.com',
    required: true,
    mappable: false,
  },
  {
    key: 'password',
    label: 'Password',
    type: 'string',
    required: true,
    secret: true,
    mappable: false,
    validation: { min: 8, max: 512 },
    helpText: 'Use at least 8 characters.',
  },
]
export type Account = { id: string; email: string; workspaceId: string; scopes: string[] }
function target() {
  const next = new URLSearchParams(location.search).get('next')
  if (next && /^\/(workflows|integrations|connections|runs|settings|approve)(\/|\?|$)/.test(next)) {
    const url = new URL(next, location.origin)
    if (url.origin === location.origin) return url.pathname + url.search
  }
  return '/workflows'
}
export function SignIn({ signup = false }: { signup?: boolean }) {
  const [values, set] = useState<Values>({})
  const task = useTask(),
    [submitted, submit] = useState(false)
  const action = signup ? 'Create account' : 'Sign in'
  return (
    <main className="account">
      <Stack gap={24}>
        <Logo mark={<img alt="" width={32} height={32} src="/mark.svg" />} />
        <Card>
          <CardBody>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                submit(true)
                void task.run(async () => {
                  await api(signup ? '/auth/signup' : '/auth/login', 'POST', values)
                  go(target())
                })
              }}
            >
              <Stack gap={22}>
                <PageHeader title={signup ? 'Create your account' : 'Sign in to Trigloop'} />
                <SchemaForm
                  fields={fields}
                  value={values}
                  onChange={set}
                  context={{ mode: 'auth', showErrors: submitted }}
                />
                {task.message}
                <Button type="submit" loading={task.busy}>
                  {action}
                </Button>
                <Inline>
                  {signup ? 'Already have an account?' : 'New to Trigloop?'}{' '}
                  <a href={(signup ? '/login' : '/signup') + location.search}>
                    {signup ? 'Sign in' : 'Create account'}
                  </a>
                </Inline>
              </Stack>
            </form>
          </CardBody>
        </Card>
      </Stack>
    </main>
  )
}
export function SignOut() {
  const task = useTask()
  return (
    <Stack>
      {task.message}
      <Button
        variant="secondary"
        loading={task.busy}
        onClick={() =>
          task.run(async () => {
            await api('/auth/logout', 'POST')
            go('/login')
          })
        }
      >
        Sign out
      </Button>
    </Stack>
  )
}
export function Guard({ children, path }: { children: ReactNode; path: string }) {
  const publicPage =
    path === '/login' || path === '/signup' || (import.meta.env.DEV && path === '/__gallery')
  const query = useData<Account>('/auth/me', false, !publicPage)
  const unauthorized = query.error instanceof RequestError && query.error.status === 401
  useEffect(() => {
    if (!publicPage && unauthorized)
      window.location.replace(
        '/login?next=' + encodeURIComponent(location.pathname + location.search),
      )
  }, [publicPage, unauthorized])
  if (publicPage || query.data) return <>{children}</>
  if (unauthorized) return <Spinner />
  return <Pending error={query.error} retry={() => query.refetch()} />
}
