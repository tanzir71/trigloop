import { Button, Drawer, Logo, StepCard, Stepper, StatusPill } from '@trigloop/ui'
import { SchemaForm } from '@trigloop/schema-form'
import { IntegrationManifestSchema } from '@trigloop/schema'
import mock from '../../../integrations/mockcrm/manifest.json'
import { Art } from './Frame'
const steps = [
  ['Trigger', 'Catch hook — Webhooks', 'zap'],
  ['Filter', 'Filter — work emails only', 'filter'],
  ['Formatter', 'Title-case the name', 'type'],
  ['Action', 'Create contact — CRM', 'link'],
]
const fields = IntegrationManifestSchema.parse(mock).actions[0].inputs.map((f) =>
  f.key === 'email'
    ? { ...f, helpText: 'Insert data from earlier steps with the token picker.' }
    : f,
)
const values = {
  name: '{{steps.s3.output.value}}',
  email: '{{trigger.body.email}}',
  ownerId: 'Sam Rivera',
  tags: [{ tag: 'signup' }, { tag: 'trial' }],
}
export function Preview() {
  return (
    <div className="window" inert>
      <div className="bar">
        <div>
          {['red', 'yellow', 'green'].map((n) => (
            <Art name={n} size={10} key={n} />
          ))}
        </div>
        trigloop.local/workflows/new-signup-to-crm
      </div>
      <div className="editor">
        <aside>
          <Logo mark={<Art name="app-mark" size={28} />} />
          {['Workflows', 'Integrations', 'Connections', 'Runs', 'Settings'].map((label, i) => (
            <div key={label}>
              <Art name={'nav-' + ['zap', 'braces', 'key', 'list', 'server'][i]} />
              {label}
            </div>
          ))}
        </aside>
        <div className="canvas">
          <div className="canvas-head">
            <div>
              New signup → CRM<small>1,284 runs · last run 2 min ago</small>
            </div>
            <span>
              On <Art name="switch" width={36} height={20} />
            </span>
          </div>
          <Stepper>
            {steps.map(([type, title, icon], i) => (
              <StepCard
                key={type}
                heading={title}
                detail={i + 1 + ' · ' + type}
                icon={
                  <span className={'tile ' + icon}>
                    <Art name={'step-' + icon} size={20} />
                  </span>
                }
              >
                <StatusPill
                  status={i === 3 ? 'running' : 'success'}
                  icon={<Art name={i === 3 ? 'running-dot' : 'success-dot'} size={6} />}
                />
              </StepCard>
            ))}
            <span className="add-step">
              <Art name="add" size={14} />
              Add step
            </span>
          </Stepper>
        </div>
        <Drawer
          inline
          className="preview-drawer"
          title={
            <div className="drawer-head">
              <span className="tile link">
                <Art name="link-field" size={18} />
              </span>
              <div>
                Create contact<small>CRM · Action</small>
              </div>
            </div>
          }
        >
          <div className="preview-tabs">
            Setup <span>Configure</span> Test
          </div>
          <SchemaForm
            fields={fields}
            value={values}
            context={{
              mode: 'config',
              readOnly: true,
              tokenIcon: <Art name="token" size={12} />,
              selectIcon: <Art name="dropdown" size={14} />,
            }}
          />
          <div className="callout">
            <Art name="info" />
            This form is rendered from the integration’s JSON manifest. No custom UI code.
          </div>
          <div className="drawer-btns">
            <Button size="lg" variant="secondary">
              Test step
            </Button>
            <Button size="lg">Save</Button>
          </div>
        </Drawer>
      </div>
    </div>
  )
}
