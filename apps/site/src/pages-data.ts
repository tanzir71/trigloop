import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { url, repo } from './site.mjs'
import { spec } from './catalog'

export const guides = [
  ['Get started', 'quickstart', 'Quickstart'],
  ['Get started', 'self-hosting', 'Self-host with Docker'],
  ['Concepts', 'workflows', 'Workflows and triggers'],
  ['Concepts', 'runs', 'Runs and retries'],
  ['Integrations', 'integrations', 'Add an integration'],
  ['Integrations', 'manifest-spec', 'Integration manifest spec'],
  ['Agents', 'agent-quickstart', 'Agent quickstart'],
  ['Agents', 'mcp-server', 'MCP server'],
  ['Agents', 'cli', 'CLI'],
  ['Agents', 'api-tokens', 'API tokens'],
  ['Reference', 'llms-txt', 'llms.txt'],
].map(([group, slug, title]) => ({
  group,
  title,
  slug,
  path: slug === 'quickstart' ? 'docs' : 'docs/' + slug,
  file:
    slug === 'manifest-spec'
      ? 'docs/handover/03-integration-manifest.md'
      : 'apps/site/src/guides/' + slug + '.md',
}))

const manifestIntro = `An integration is one JSON file. It describes how to authenticate, which triggers and actions exist, and the fields each one needs. Trigloop renders every form from it and runs every request from it.

> Run \`pnpm validate:integrations\` to check every manifest. Validation errors include a JSON path and a reason.

## Top-level fields

| Field | Type | Description |
| --- | --- | --- |
| \`manifestVersion\` | 1 | Schema version |
| \`id\` | string | Unique ID matching the directory name |
| \`name\` | string | Display name in the catalog |
| \`auth\` | AuthSpec | The credentials and how to apply them |
| \`triggers\` | TriggerSpec[] | Events that start workflows |
| \`actions\` | ActionSpec[] | Operations available as workflow steps |

`

export const pages: Record<string, [string, string]> = {
  ...Object.fromEntries(
    guides.map((g) => [
      g.path,
      [
        g.title,
        g.slug === 'manifest-spec'
          ? manifestIntro + spec.slice(spec.indexOf('## Top level'))
          : readFileSync(resolve(process.cwd(), '../..', g.file), 'utf8').replaceAll(
              '](/',
              '](' + url(),
            ),
      ],
    ]),
  ),
  about: [
    'About Trigloop',
    'Trigloop is an MIT-licensed workflow automation project designed and built by [tanziro.com](https://tanziro.com). Every integration starts with a JSON file. Explore the [source code](' +
      repo +
      ') or follow the [build log](' +
      repo +
      '/blob/main/PROGRESS.md).',
  ],
  blog: [
    'Why integrations start with JSON',
    'A single file can describe the credentials an API needs, the fields a user fills in and the request that runs when a step fires. Trigloop uses that same description to generate a form and an agent tool.\n\n## One change, two clients\n\nAdd a required field to a manifest and the web form and tool schema both pick it up. The validator checks references before a workflow starts. [Explore a working example](' +
      url('integrations/mockcrm/') +
      ').',
  ],
  privacy: [
    'Privacy',
    'This static website uses self-hosted fonts and has no analytics or advertising scripts. Search runs in your browser. Copy buttons write to the clipboard when pressed. GitHub Pages hosts the site and processes web requests under [GitHub’s privacy statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement).',
  ],
  terms: [
    'Terms',
    'Trigloop is distributed under the [MIT licence](' +
      repo +
      '/blob/main/LICENSE). The software comes without warranty. Third-party services have their own terms. Review the permissions granted to every connection before running a workflow.',
  ],
}
