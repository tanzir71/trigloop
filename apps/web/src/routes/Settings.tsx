import {
  Button,
  PageHeader,
  Section,
  Stack,
  KeyValueList,
  Card,
  CardBody,
  CopyButton,
  Inline,
} from '@trigloop/ui'
import { useData } from '../api'
import { Pending } from '../shared'
export function Settings({ theme, cycle }: { theme: string; cycle: () => void }) {
  const health = useData<{ version: string }>('/health')
  const url = location.origin + '/api'
  return (
    <Stack gap={24}>
      <PageHeader title="Settings" />
      <Card>
        <CardBody>
          <Section title="Account">
            <p>Local development workspace</p>
          </Section>
        </CardBody>
      </Card>
      <Card>
        <CardBody>
          <Section
            title="Appearance"
            actions={
              <Button variant="secondary" onClick={cycle}>
                Change theme
              </Button>
            }
          >
            Current theme · {theme}
          </Section>
        </CardBody>
      </Card>
      <Card>
        <CardBody>
          <Section title="API">
            {health.data ? (
              <KeyValueList
                data={{
                  'Base URL': (
                    <Inline>
                      {url}
                      <CopyButton text={url} />
                    </Inline>
                  ),
                  Version: health.data.version,
                  Schema: <a href="/api/openapi.json">OpenAPI</a>,
                }}
              />
            ) : (
              <Pending error={health.error} />
            )}
          </Section>
        </CardBody>
      </Card>
    </Stack>
  )
}
