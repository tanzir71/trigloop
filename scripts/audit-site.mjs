import { spawnSync } from 'node:child_process'
import process from 'node:process'
import { mkdirSync, readFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'
import { SITE_URL } from '../apps/site/src/site.mjs'
import { URL } from 'node:url'

const dir = 'apps/site/test-results'
mkdirSync(dir, { recursive: true })
const path = dir + '/lighthouse.json'
const base = process.env.CHECK_SITE_URL ?? 'http://localhost:4322' + new URL(SITE_URL).pathname
const chrome = chromium.executablePath()
if (!process.env.CHROME_PATH && existsSync(chrome)) process.env.CHROME_PATH = chrome
const cli = fileURLToPath(new URL('../node_modules/lighthouse/cli/index.js', import.meta.url))
const run = spawnSync(
  process.execPath,
  [
    cli,
    base,
    '--quiet',
    '--chrome-flags=--headless --disable-gpu',
    '--output=json',
    '--output-path=' + path,
    '--only-categories=performance,accessibility,best-practices,seo',
  ],
  { stdio: 'inherit', windowsHide: true },
)
if (run.status !== 0) throw Error('Mobile Lighthouse run failed')
const { categories, audits } = JSON.parse(readFileSync(path, 'utf8'))
const scores = Object.fromEntries(
  Object.entries(categories).map(([key, category]) => [key, category.score * 100]),
)
const lcp = audits['largest-contentful-paint'].numericValue
const cls = audits['cumulative-layout-shift'].numericValue
const js =
  audits['resource-summary'].details.items.find((item) => item.resourceType === 'script')
    ?.transferSize ?? 0
process.stdout.write(JSON.stringify({ scores, lcp, cls, js }, null, 2) + '\n')
if (Object.values(scores).some((score) => score < 95) || lcp >= 2000 || cls >= 0.05 || js >= 50000)
  throw Error('Mobile budget exceeded. See ' + path)
