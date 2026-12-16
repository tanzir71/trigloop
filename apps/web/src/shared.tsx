import { useState } from 'react'
import { Button, EmptyState, ErrorState, Spinner, Stack } from '@trigloop/ui'
import type { ReactNode } from 'react'
export function Pending({ error, retry }: { error?: unknown; retry?: () => void }) {
  return error ? (
    <Stack>
      <ErrorState error={error} />
      {retry && (
        <Button variant="secondary" onClick={retry}>
          Try again
        </Button>
      )}
    </Stack>
  ) : (
    <Spinner />
  )
}
export function Nothing({ title, action }: { title: string; action?: ReactNode }) {
  return <EmptyState title={title} action={action} />
}
export function useTask() {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState<Error | null>(null)
  async function run(task: () => Promise<unknown>) {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      await task()
    } catch (e) {
      setError(e instanceof Error ? e : Error('Request failed'))
    } finally {
      setBusy(false)
    }
  }
  return {
    busy,
    error,
    run,
    message: error ? <ErrorState error={error} /> : null,
    clear: () => setError(null),
  }
}
