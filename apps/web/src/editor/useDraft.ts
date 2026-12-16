import { useEffect, useRef, useState } from 'react'
import { api, type Workflow } from '../api'

export function useDraft(initial: Workflow) {
  const [row, setRow] = useState(initial)
  const current = useRef(initial),
    revision = useRef(0),
    saved = useRef(0)
  const inflight = useRef<Promise<void> | null>(null),
    debounce = useRef<number>(undefined)
  const [status, show] = useState('Saved'),
    [error, report] = useState<Error>()
  function replace(next: Workflow) {
    current.current = next
    setRow(next)
  }
  async function flush() {
    clearTimeout(debounce.current)
    if (inflight.current) await inflight.current
    if (saved.current === revision.current) return current.current
    if (inflight.current) return flush()
    const seq = revision.current
    const { id, name, definition } = current.current
    show('Saving…')
    inflight.current = api<Workflow>('/workflows/' + id, 'PUT', { name, definition })
      .then((next) => {
        saved.current = seq
        if (revision.current === seq) {
          replace(next)
          show('Saved')
          report(undefined)
        } else replace({ ...current.current, version: next.version, webhookUrl: next.webhookUrl })
      })
      .catch((err) => {
        show('Error')
        report(err)
        throw err
      })
      .finally(() => {
        inflight.current = null
      })
    await inflight.current
    if (revision.current !== seq) return flush()
    return current.current
  }
  function change(patch: Partial<Workflow>) {
    if (current.current.enabled) return
    replace({ ...current.current, ...patch })
    revision.current++
    show('Saving…')
    report(undefined)
    clearTimeout(debounce.current)
    debounce.current = window.setTimeout(() => {
      void flush().catch(() => {})
    }, 1000)
  }
  useEffect(() => {
    function guard(e: BeforeUnloadEvent) {
      if (saved.current !== revision.current) {
        e.preventDefault()
        e.returnValue = true
      }
    }
    window.addEventListener('beforeunload', guard)
    return () => {
      clearTimeout(debounce.current)
      window.removeEventListener('beforeunload', guard)
    }
  }, [])
  return { row, change, flush, replace, status, error }
}
