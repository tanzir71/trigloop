import { ButtonLink, Logo } from '@trigloop/ui'
import { repo, url } from './site.mjs'
import { Menu } from 'lucide-react'
export function Art({
  name,
  size = 16,
  width = size,
  height = size,
}: {
  name: string
  size?: number
  width?: number
  height?: number
}) {
  return <img src={url('art/' + name + '.svg')} width={width} height={height} alt="" />
}
const links = [
  ['Product', '#features'],
  ['Integrations', 'integrations/'],
  ['Docs', 'docs/'],
  ['Self-hosting', 'docs/self-hosting/'],
  ['Pricing', '#pricing'],
  ['Blog', 'blog/'],
]
const columns = [
  [
    'Product',
    ['Features', '#features'],
    links[1],
    links[4],
    ['Changelog', repo + '/blob/main/PROGRESS.md'],
  ],
  [
    'Resources',
    ['Documentation', 'docs/'],
    ['Manifest spec', 'docs/manifest-spec/'],
    ['Self-hosting guide', 'docs/self-hosting/'],
    ['Agent tools', 'agents/'],
    links[5],
  ],
  [
    'Compare',
    ['Workflow files in Git', 'compare/n8n-git-without-business-plan/'],
    ...['Zapier', 'Make', 'n8n', 'IFTTT', 'Automatisch'].map((n) => [
      n + ' alternative',
      'compare/' + n.toLowerCase() + '-alternative/',
    ]),
  ],
  ['Company', ['GitHub', repo], ['About', 'about/'], ['Privacy', 'privacy/'], ['Terms', 'terms/']],
] as [string, ...string[][]][]
function Brand() {
  return (
    <a href={url()} aria-label="Trigloop home">
      <Logo mark={<Art name="mark" size={32} />} />
    </a>
  )
}
export function Nav() {
  const nav = links.map(([name, path]) => (
    <a key={name} href={url(path)}>
      {name}
    </a>
  ))
  return (
    <header className="ink mast">
      <nav className="wrap" aria-label="Main">
        <Brand />
        <div className="links">{nav}</div>
        <div className="actions">
          <a className="star" href={repo}>
            Star on GitHub
          </a>
          <ButtonLink variant="inverse" size="lg" href={url('docs/')}>
            Get started <Art name="arrow-ink" />
          </ButtonLink>
          <details className="mobile-menu">
            <summary aria-label="Navigation menu">
              <Menu size={22} />
            </summary>
            <div>
              {nav}
              <a href={repo}>Star on GitHub</a>
            </div>
          </details>
        </div>
      </nav>
    </header>
  )
}
export function Footer() {
  return (
    <footer>
      <div className="wrap">
        <div className="footer-links">
          <div>
            <Brand />
            <p>
              The open-source, self-hosted workflow automation platform. A Zapier alternative you
              own.
            </p>
          </div>
          {columns.map(([title, ...items]) => (
            <div key={title}>
              <h3>{title}</h3>
              {items.map(([label, path]) => (
                <a key={label} href={path.startsWith('https') ? path : url(path)}>
                  {label}
                </a>
              ))}
            </div>
          ))}
        </div>
        <div className="copyright">
          <span>© 2026 Trigloop. MIT. Hosted on GitHub Pages.</span>
          <span>
            Designed &amp; built by <a href="https://tanziro.com">tanziro.com</a>
          </span>
        </div>
      </div>
    </footer>
  )
}
export function Deploy({ inverse = false }) {
  return (
    <ButtonLink
      variant={inverse ? 'inverse' : 'primary'}
      size="lg"
      href={url('docs/self-hosting/')}
    >
      Deploy in 5 minutes <Art name={inverse ? 'arrow-ink' : 'arrow-light'} />
    </ButtonLink>
  )
}
export function Cta() {
  return (
    <div className="wrap closing">
      <section className="ink band">
        <h2>Own your automations.</h2>
        <p>
          Deploy Trigloop in five minutes and build your first workflow today. MIT licensed,
          self-hosted, and yours to extend.
        </p>
        <div className="actions">
          <Deploy inverse />
          <ButtonLink size="lg" variant="onDark" href={repo}>
            Star on GitHub
          </ButtonLink>
        </div>
      </section>
    </div>
  )
}
