// @vitest-environment jsdom
import { test, expect, afterEach, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import Gallery from './Gallery'
import { galleryApi } from './load-manifests'
import {
  Select,
  Combobox,
  RepeatableList,
  CopyButton,
  Dialog,
  Drawer,
  Button,
  Tabs,
} from '@trigloop/ui'

afterEach(cleanup)
test('every primitive renders together with accessible names and states', async () => {
  const user = userEvent.setup()
  const log = vi.spyOn(console, 'error')
  const { container } = render(
    <main>
      <Gallery />
    </main>,
  )
  expect(galleryApi.list().length).toBeGreaterThanOrEqual(8)
  for (const m of galleryApi.list())
    expect(screen.getByRole('heading', { name: m.name })).toBeTruthy()
  expect(log).not.toHaveBeenCalled()
  expect(container.querySelectorAll('section, h2').length).toBeGreaterThan(5)
  await user.click(screen.getByText('Show toast'))
  expect(screen.getByText('Saved')).toBeTruthy()
  const result = await axe(container, { rules: { 'color-contrast': { enabled: false } } })
  expect(result.violations.map((v) => [v.id, v.nodes.map((n) => n.html)])).toEqual([])
}, 15000)
test.each([Dialog, Drawer])('keyboard opens, traps and closes %s', async (Overlay) => {
  const user = userEvent.setup()
  render(
    <Overlay trigger={<Button>Open</Button>} title="Details">
      <Button>Inside</Button>
    </Overlay>,
  )
  await user.tab()
  await user.keyboard('{Enter}')
  expect(screen.getByRole('dialog').contains(document.activeElement)).toBe(true)
  await user.tab()
  await user.tab()
  expect(screen.getByRole('dialog').contains(document.activeElement)).toBe(true)
  await user.keyboard('{Escape}')
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  await waitFor(() => expect(document.activeElement).toBe(screen.getByText('Open')))
})
const options = [
  { value: 'a', label: 'Alpha' },
  { value: 'b', label: 'Beta' },
]
test('select and combobox support keyboard focus and selection', async () => {
  const user = userEvent.setup(),
    set = vi.fn()
  render(
    <>
      <Select options={options} aria-label="Select" />
      <Combobox options={options} aria-label="Find" onValueChange={set} />
    </>,
  )
  await user.tab()
  const select = screen.getByLabelText('Select')
  expect(document.activeElement).toBe(select)
  await user.selectOptions(select, 'b')
  expect((select as HTMLSelectElement).value).toBe('b')
  await user.tab()
  await user.keyboard('{ArrowDown}{Enter}')
  expect(set).toHaveBeenCalledWith('b')
})
test('tabs switch with arrow keys', async () => {
  const user = userEvent.setup()
  render(<Tabs items={options} />)
  await user.tab()
  await user.keyboard('{ArrowRight}')
  await waitFor(() => expect(screen.getByRole('tab', { selected: true }).textContent).toBe('Beta'))
})
test('repeatable list reorders and adds with the keyboard', async () => {
  const user = userEvent.setup(),
    change = vi.fn()
  render(
    <RepeatableList
      items={['A', 'B']}
      renderRow={(v) => v}
      create={() => 'C'}
      onItemsChange={change}
    />,
  )
  await user.tab()
  await user.keyboard('{Enter}')
  expect(change).toHaveBeenCalledWith(['B', 'A'])
  screen.getByText('Add').focus()
  await user.keyboard(' ')
  expect(change).toHaveBeenCalledWith(['A', 'B', 'C'])
})
test('keyboard copies and announces success', async () => {
  const user = userEvent.setup()
  render(<CopyButton text="Example" />)
  await user.tab()
  await user.keyboard('{Enter}')
  expect(await navigator.clipboard.readText()).toBe('Example')
  expect(await screen.findByText('Copied')).toBeTruthy()
})
