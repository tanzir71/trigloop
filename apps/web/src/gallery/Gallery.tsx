import { ManifestGallery } from './Manifests'
import * as UI from '@trigloop/ui'
import { useState } from 'react'
import { Plus, Box, Info } from 'lucide-react'
const choices = [
  { value: 'a', label: 'Alpha' },
  { value: 'b', label: 'Beta' },
]
const columns: UI.Column<UI.Choice>[] = [
  { label: 'Label', render: (item) => item.label, sort: (item) => item.label },
  { label: 'Value', render: (item) => item.value },
]
export default function Gallery() {
  const [rows, change] = useState(['First', 'Second'])
  const [v, set] = useState('')
  const [json, edit] = useState('{"ok": true}')
  const { toast, toaster } = UI.useToast()
  return (
    <UI.Stack gap={32}>
      <UI.PageHeader
        title="Component gallery"
        description="Shared controls, states and patterns"
        actions={<UI.Logo mark={<Box />} />}
      />
      <UI.Section title="Navigation">
        <UI.SideNav
          aria-label="Examples"
          items={[{ label: 'Gallery', href: '/__gallery' }]}
          active="/__gallery"
        />
        <UI.Breadcrumbs
          items={[
            { label: 'Home', href: '/' },
            { label: 'Components', href: '/__gallery' },
          ]}
        />
        <UI.Tabs
          items={[
            { value: 'a', label: 'First tab', content: 'First panel' },
            { value: 'b', label: 'Second tab', content: 'Second panel' },
            { value: 'd', label: 'Unavailable', disabled: true },
          ]}
        />
        <UI.Pagination page={1} onNext={() => toast('Next page')} />
      </UI.Section>
      <UI.Section title="Actions">
        <UI.Inline>
          {(['primary', 'secondary', 'ghost', 'danger', 'inverse', 'onDark'] as const).map(
            (variant) => (
              <UI.Button key={variant} variant={variant} onClick={() => toast(variant)}>
                {variant}
              </UI.Button>
            ),
          )}
          <UI.Button loading>Working</UI.Button>
          <UI.Button disabled>Disabled</UI.Button>
          <UI.ButtonGroup>
            <UI.IconButton label="Add example">
              <Plus />
            </UI.IconButton>
            <UI.CopyButton text="Example" />
          </UI.ButtonGroup>
          <UI.DropdownMenu items={[{ label: 'Notify', onSelect: () => toast('Saved') }]}>
            Options
          </UI.DropdownMenu>
        </UI.Inline>
      </UI.Section>
      <UI.Section title="Inputs">
        <UI.Grid>
          <UI.Field label="Title" required error="Enter a title">
            <UI.TextInput />
          </UI.Field>
          <UI.Field label="Disabled">
            <UI.TextInput disabled />
          </UI.Field>
          <UI.Field label="Search">
            <UI.SearchInput />
          </UI.Field>
          <UI.Field label="Amount">
            <UI.NumberInput />
          </UI.Field>
          <UI.Field label="Date and time">
            <UI.DateTimeInput />
          </UI.Field>
          <UI.Field label="Secret">
            <UI.SecretInput saved />
          </UI.Field>
          <UI.Field label="Notes">
            <UI.TextArea />
          </UI.Field>
          <UI.Field label="Choice">
            <UI.Select options={choices} />
          </UI.Field>
          <UI.Field label="Find choice">
            <UI.Combobox options={choices} value={v} onValueChange={set} creatable />
          </UI.Field>
          <UI.Field label="Multi">
            <UI.MultiSelect options={choices} />
          </UI.Field>
          <UI.Field label="Enabled">
            <UI.Switch />
          </UI.Field>
          <UI.Field label="Checked">
            <UI.Checkbox />
          </UI.Field>
        </UI.Grid>
        <UI.SplitPane>
          <UI.Field label="JSON">
            <UI.CodeEditor language="json" value={json} onChange={(e) => edit(e.target.value)} />
          </UI.Field>
          <UI.Fieldset legend="Rows">
            <UI.RepeatableList
              items={rows}
              create={() => ''}
              onItemsChange={change}
              renderRow={(item, i, update) => (
                <UI.TextInput
                  aria-label={'Row ' + (i + 1)}
                  value={item}
                  onChange={(e) => update(e.target.value)}
                />
              )}
            />
          </UI.Fieldset>
        </UI.SplitPane>
      </UI.Section>
      <UI.Section title="Data">
        <UI.Card>
          <UI.CardHeader>
            <UI.Inline>
              <UI.IntegrationIcon name="Example" icon="lucide:globe" />
              <UI.Badge>Example</UI.Badge>
              <UI.Timestamp value={Date.now()} />
              <UI.Duration ms={145} />
            </UI.Inline>
          </UI.CardHeader>
          <UI.CardBody>
            <UI.KeyValueList data={{ Count: 2 }} />
            <UI.JsonTree value={choices} />
            <UI.CodeBlock>{json}</UI.CodeBlock>
          </UI.CardBody>
          <UI.CardFooter>
            <UI.Inline>
              {['queued', 'running', 'success', 'failed', 'skipped', 'filtered', 'unknown'].map(
                (status) => (
                  <UI.StatusPill key={status} status={status} />
                ),
              )}
            </UI.Inline>
          </UI.CardFooter>
        </UI.Card>
        <UI.Table columns={columns} rows={choices} rowKey={(item) => item.value} />
        <UI.Table
          columns={columns}
          rows={[]}
          rowKey={(item) => item.value}
          empty={<UI.EmptyState title="No rows" body="Add a row to begin." />}
        />
        <UI.Stepper>
          <UI.StepCard heading="Example" detail="Step 1" icon={<Box />} />
        </UI.Stepper>
      </UI.Section>
      <UI.Section title="Feedback">
        <UI.Inline>
          <UI.Button onClick={() => toast('Saved')}>Show toast</UI.Button>
          {toaster}
          <UI.Spinner />
        </UI.Inline>
        <UI.Skeleton />
        {(['info', 'success', 'warning', 'danger'] as const).map((t) => (
          <UI.Alert tone={t} key={t}>
            {t}
          </UI.Alert>
        ))}
        <UI.ErrorState error="Example error" />
      </UI.Section>
      <UI.Divider />
      <UI.Section title="Overlays">
        <UI.Inline>
          <UI.Dialog title="Example dialog" trigger={<UI.Button>Dialog</UI.Button>}>
            Focus stays inside.
          </UI.Dialog>
          <UI.Drawer title="Example drawer" trigger={<UI.Button>Drawer</UI.Button>}>
            Configuration
          </UI.Drawer>
          <UI.ConfirmDialog
            title="Confirm changes"
            trigger={<UI.Button>Confirm dialog</UI.Button>}
            onConfirm={() => toast('Confirmed')}
          />
          <UI.Popover trigger={<UI.Button>Popover</UI.Button>}>Extra details</UI.Popover>
          <UI.Tooltip trigger={<UI.Button>Tooltip</UI.Button>}>More information</UI.Tooltip>
        </UI.Inline>
      </UI.Section>
      <UI.Section title="Site">
        <UI.Drawer inline title="Inline drawer">
          Read-only configuration
        </UI.Drawer>
        <UI.FeatureCard title="Feature" icon={<Info />}>
          Description
        </UI.FeatureCard>
        <UI.Accordion question="How does it work?" icon="+">
          Expand to read.
        </UI.Accordion>
        <UI.ButtonLink href="/">Home</UI.ButtonLink>
        <UI.PreviewField label="Read-only">Value</UI.PreviewField>
      </UI.Section>
      <ManifestGallery />
    </UI.Stack>
  )
}
