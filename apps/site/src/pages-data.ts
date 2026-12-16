import { url, repo } from './site.mjs'
export const pages: Record<string, [string, string]> = {
  docs: [
    'Trigloop quickstart',
    `Trigloop is a self-hosted workflow automation project. Start with a trigger, add actions and use the run log to check what happened.

## Try the manifest tools

The public repository is under active development. The [progress log](${repo}/blob/main/PROGRESS.md) tracks which parts of the product are ready.

Install Node.js 22 and pnpm 10, then run these commands.

\`\`\`sh
git clone ${repo}.git
cd trigloop
pnpm install
pnpm validate:integrations
pnpm test
\`\`\`

## Add your first integration

Copy a folder from the [integration directory](${url('integrations/')}). Set the directory name and the manifest ID to the same unique value. Define the authentication fields and the HTTP operations, then validate again. Keep credentials out of the manifest.

Read the [manifest specification](${url('docs/manifest-spec/')}) for field types and template syntax.`,
  ],
  'docs/manifest-spec': [
    'Integration manifest spec',
    'How a JSON manifest defines authentication, triggers, actions and fields.',
  ],
  'docs/self-hosting': [
    'Self-host Trigloop with Docker',
    `The application and container are being built. Check the [release log](${repo}/blob/main/PROGRESS.md) before deploying. The Docker command on the homepage describes the planned image. For now, [run the schema tools locally](${url('docs/')}).

## Prepare your server

Use a persistent volume for the SQLite database and uploaded files. Generate a random 32-byte encryption key for each installation. Store it separately from the volume and include it in your secure recovery plan.

## Public access

Put a TLS reverse proxy in front of port 4000. Set PUBLIC_BASE_URL to the HTTPS address clients will use for webhook delivery and OAuth callbacks.

## Backups and upgrades

Keep a consistent SQLite backup, the files directory and the manifests together. Restore into an isolated instance to test backups before upgrading.`,
  ],
  agents: [
    'Let your AI agent run your automations',
    'The MCP server, CLI and OpenAPI interface share a single API. Review the planned tools and human approval flow below.',
  ],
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
