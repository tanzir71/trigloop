import { Button, ButtonLink, FeatureCard, Accordion } from '@trigloop/ui'
import { Art, Deploy, Cta } from './Frame'
import { Preview } from './Preview'
import { url, absolute } from './site.mjs'
import { steps, features, checks, faq, comparison, licences } from './content/home.json'

const command = 'docker compose up --build -d'
const prompt =
  'Set up Trigloop for me. Read ' +
  absolute('llms.txt') +
  ', run it with Docker and add it as an MCP server. Then build and test a workflow that sends new website sign-ups to my CRM. Send me a link to approve each connection, and never handle my passwords yourself.'
const pills = [
  ['Webhooks', 'zap'],
  ['Schedule', 'clock'],
  ['HTTP Request', 'globe'],
  ['Filter', 'filter'],
  ['Formatter', 'type'],
  ['Delay', 'clock'],
  ['GitHub', 'braces'],
  ['Your API — one JSON file', 'plus'],
]
function Hero() {
  return (
    <section className="ink hero">
      <div className="wrap">
        <div className="chip">
          <Art name="bullet" size={6} />
          MIT licensed · Agent-native · Self-hosted
        </div>
        <h1>
          The open-source Zapier alternative <br />
          you extend with one JSON file
        </h1>
        <p>
          Trigloop runs webhook, schedule and polling workflows on your own server. Every
          integration is a JSON manifest, and a built-in MCP server and CLI let your AI agent
          install, build, test and run workflows for you.
        </p>
        <div className="actions">
          <Deploy />
          <ButtonLink variant="onDark" size="lg" href={url('docs/')}>
            Read the docs
          </ButtonLink>
        </div>
        <div className="install">
          <Art name="terminal" />
          <code>
            <a href={url('docs/self-hosting/')}>From the repo</a> $ {command}
          </code>
          <Button variant="ghost" size="sm" aria-live="polite" data-copy={command}>
            Copy
          </Button>
        </div>
        <div className="agent-card">
          <div>
            <span>
              <Art name="prompt-terminal" />
              Or hand it to your AI agent
            </span>
            <small>Claude Code · Codex · Cursor · any MCP client</small>
          </div>
          <code>{prompt}</code>
          <div>
            <Button size="lg" data-copy={prompt} aria-live="polite">
              Copy prompt
            </Button>
            <a href={url('llms.txt')}>Read llms.txt</a>
            <a href={url('agents/#tools')}>MCP tools reference</a>
          </div>
        </div>
        <div className="proof">
          {[
            'MIT licensed, no paid enterprise edition',
            'One container, SQLite by default',
            'Run history stays on your server',
          ].map((p) => (
            <span key={p}>
              <Art name="tick" />
              {p}
            </span>
          ))}
        </div>
        <Preview />
      </div>
    </section>
  )
}
export function Heading({
  eyebrow,
  title,
  body,
}: {
  eyebrow: string
  title: string
  body?: string
}) {
  return (
    <div className="heading">
      <div className="eyebrow">{eyebrow}</div>
      <h2>{title}</h2>
      {body && <p>{body}</p>}
    </div>
  )
}
export function Cards({ items, icons }: { items: typeof steps; icons: string[] }) {
  return (
    <div className="cards">
      {items.map((item, i) => (
        <FeatureCard key={item.title} icon={<Art name={icons[i]} size={20} />} title={item.title}>
          {item.body}
        </FeatureCard>
      ))}
    </div>
  )
}
export function Comparison({ rows, label }: { rows: string[][]; label: string }) {
  return (
    <div className="comparison" tabIndex={0} role="region" aria-label={label}>
      <table>
        <thead>
          <tr>
            {rows[0].map((h, i) => (
              <th scope="col" key={h}>
                {i === 0 && !h ? <span className="sr-only">Feature</span> : h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.slice(1).map(([h, ...cells]) => (
            <tr key={h}>
              <th scope="row">{h}</th>
              {cells.map((c, i) => (
                <td key={i}>
                  <div>
                    {(i === 0 || (label === 'Hosted tools' && cells.length === 2)) && (
                      <Art name={i === 0 ? 'yes' : 'no'} />
                    )}
                    {c}
                  </div>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
export function Questions({ items }: { items: typeof faq }) {
  return (
    <div className="questions">
      {items.map((f) => (
        <Accordion key={f.question} open question={f.question} icon={<Art name="down" size={20} />}>
          {f.answer}
        </Accordion>
      ))}
    </div>
  )
}
export function Home({ code }: { code: string }) {
  return (
    <>
      <Hero />
      <section className="wrap strip">
        <p>Ships with core building blocks, and connects to anything with an HTTP API</p>
        <div>
          {pills.map(([label, icon], i) => (
            <a key={label} href={url(i === 7 ? 'docs/manifest-spec/' : 'integrations/')}>
              <span className={'tile ' + icon}>
                <Art name={'pill-' + icon} size={16} />
              </span>
              {label}
            </a>
          ))}
        </div>
      </section>
      <section className="wrap slice" id="product">
        <Heading
          eyebrow="How it works"
          title="Automate a workflow in three steps"
          body="Connect a trigger, map data between steps, and switch it on. Trigloop handles queuing, retries and logging."
        />
        <Cards items={steps} icons={['zap', 'link', 'refresh']} />
      </section>
      <section className="ink">
        <div className="wrap manifest">
          <div>
            <Heading
              eyebrow="Schema-driven by design"
              title="Add an integration with one JSON file"
              body="Integrations in Trigloop are manifests, not custom pages. Auth forms, step settings, dropdowns and output views are all rendered from the schema by one shared set of components."
            />
            <ul>
              {checks.map((check) => (
                <li key={check}>
                  <Art name="check" />
                  {check}
                </li>
              ))}
            </ul>
            <ButtonLink size="lg" variant="inverse" href={url('docs/manifest-spec/')}>
              Read the manifest spec <Art name="arrow-ink" />
            </ButtonLink>
          </div>
          <div className="sample">
            <div>
              <Art name="code" />
              integrations/acme-crm/manifest.json
            </div>
            <div dangerouslySetInnerHTML={{ __html: code }} />
          </div>
        </div>
      </section>
      <section className="wrap slice" id="features">
        <Heading
          eyebrow="Everything you need"
          title="Built for reliable automation"
          body="The essentials of a hosted automation platform, without the per-task bill, the licence surprises or the vendor lock-in."
        />
        <Cards
          items={features}
          icons={[
            'zap',
            'list',
            'refresh',
            'database',
            'shield',
            'server',
            'shield',
            'braces',
            'link',
          ]}
        />
      </section>
      <div className="white">
        <section className="wrap slice" id="pricing">
          <Heading
            eyebrow="Trigloop vs hosted tools"
            title="A Zapier alternative without the per-task bill"
            body="Hosted automation platforms are great until you hit task limits, data-residency rules or a missing integration. Here is how Trigloop compares."
          />
          <Comparison rows={comparison} label="Hosted tools" />
        </section>
      </div>
      <section className="wrap slice" id="licence">
        <Heading
          eyebrow="Licence you can build on"
          title="Open source with no asterisk"
          body="Many “open” automation tools are source-available or keep key features in a paid enterprise edition. Trigloop is MIT licensed end to end."
        />
        <Comparison rows={licences} label="Automation licences" />
        <small>
          Summary as of December 2026 based on each project's published licence. Not legal advice.
          Check the <a href={url('compare/open-source-automation-licenses/')}>licence</a> before you
          build on any project.
        </small>
      </section>
      <section className="wrap slice" id="faq">
        <Heading eyebrow="FAQ" title="Frequently asked questions" />
        <Questions items={faq} />
      </section>
      <Cta />
    </>
  )
}
