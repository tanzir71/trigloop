import { chromium, expect } from '@playwright/test'
import { tools } from '@trigloop/mcp/tools'
import { mkdirSync } from 'node:fs'
const base = process.env.CHECK_SITE_URL ?? 'http://localhost:4322/trigloop/'
const out = 'apps/site/test-results'
mkdirSync(out, { recursive: true })
const browser = await chromium.launch()
try {
  for (const [width, height] of [
    [1440, 900],
    [1024, 820],
    [375, 812],
    [320, 740],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height },
      permissions: ['clipboard-read', 'clipboard-write'],
    })
    const failures: string[] = []
    page.on('pageerror', (e) => failures.push(e.message))
    page.on('response', (r) => {
      if (r.status() >= 400) failures.push(r.status() + ' ' + r.url())
    })
    await page.goto(base, { waitUntil: 'networkidle' })
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({ path: out + '/' + width + '.png', fullPage: true })
    const info = await page.evaluate(() => ({
      w: document.documentElement.scrollWidth,
      h: document.documentElement.scrollHeight,
      images: Array.from(document.images)
        .filter((i) => !i.complete || !i.naturalWidth || !i.naturalHeight)
        .map((i) => i.src),
      fonts: Array.from(document.fonts)
        .filter((f) => f.status === 'loaded')
        .map((f) => f.family),
      sections: [...document.querySelectorAll('main section,main .manifest')].map((e) => [
        e.className,
        Math.round(e.getBoundingClientRect().height),
      ]),
      js:
        performance
          .getEntriesByType('resource')
          .filter((e) => e.name.endsWith('.js'))
          .reduce((a, b) => a + (b as PerformanceResourceTiming).decodedBodySize, 0) +
        [...document.scripts]
          .filter((s) => !s.src && s.type !== 'application/ld+json')
          .reduce((n, s) => n + new TextEncoder().encode(s.textContent ?? '').length, 0),
      clipped: [...document.querySelectorAll('p,h1,h2,h3,button,.tl-btn')]
        .filter((e) => e.scrollWidth > e.clientWidth + 2 && e.clientWidth > 0)
        .map((e) => e.textContent),
    }))
    console.log(width, info)
    expect(failures).toEqual([])
    expect(info.images).toEqual([])
    await expect(page.locator('footer a[href="https://tanziro.com"]')).toHaveCount(1)
    for (const section of ['features', 'pricing']) {
      await expect(page.locator('.links a[href$="#' + section + '"]')).toHaveCount(1)
      await expect(page.locator('#' + section)).toHaveCount(1)
    }
    expect(info.fonts.length).toBeGreaterThanOrEqual(2)
    expect(info.js).toBeLessThan(50000)
    expect(info.w).toBe(width)
    expect(info.clipped).toEqual([])
    await expect(page.locator('h1')).toHaveCount(1)
    await expect(page.locator('h1')).toHaveText(
      'The open-source Zapier alternative you extend with one JSON file',
    )
    await expect(page).toHaveTitle(
      'Trigloop: Open-Source, MIT-Licensed Zapier Alternative You Can Self-Host',
    )
    const data = await page
      .locator('[type="application/ld+json"]')
      .evaluateAll((nodes) => nodes.map((n) => JSON.parse(n.textContent!)))
    expect(data.map((d) => d['@type'])).toEqual(['Organization', 'SoftwareApplication', 'FAQPage'])
    expect(data[2].mainEntity).toEqual(
      await page.locator('#faq details').evaluateAll((nodes) =>
        nodes.map((d) => ({
          '@type': 'Question',
          name: d.querySelector('h3')?.textContent,
          acceptedAnswer: { '@type': 'Answer', text: d.querySelector('p')?.textContent },
        })),
      ),
    )
    for (const grid of await page.locator('.cards').all()) {
      const rows = new Map<number, number>()
      for (const box of await grid
        .locator('.tl-feature')
        .evaluateAll((nodes) => nodes.map((n) => n.getBoundingClientRect().toJSON()))) {
        expect(rows.get(box.y) ?? box.height).toBe(box.height)
        rows.set(box.y, box.height)
      }
    }
    for (const button of await page.locator('[data-copy]').all()) {
      await button.click()
      expect(await page.evaluate(() => navigator.clipboard.readText())).toEqual(
        await button.getAttribute('data-copy'),
      )
    }
    await page.locator('#faq summary').first().click()
    await expect(page.locator('#faq details[open]')).toHaveCount(6)
    if (width < 768) {
      await page.getByLabel('Navigation menu').click()
      await expect(page.locator('.mobile-menu a').first()).toBeVisible()
    }
    for (const slug of [
      'agents',
      'docs/manifest-spec',
      'integrations',
      'integrations/mockcrm',
      'compare/n8n-alternative',
    ]) {
      await page.goto(new URL(slug + '/', base).href, { waitUntil: 'load' })
      await page.evaluate(() => document.fonts.ready)
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
        slug + ' at ' + width,
      ).toBe(width)
      await expect(page.locator('h1')).toHaveCount(1)
      if (width === 1440 || width === 375)
        await page.screenshot({ path: out + '/' + slug.replace('/', '-') + '-' + width + '.png' })
      if (slug === 'agents') {
        await expect(page.locator('#tools tbody tr')).toHaveCount(tools.length)
        await page.getByText('Copy command', { exact: true }).click()
        expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(
          'claude mcp add',
        )
      }
      if (slug === 'docs/manifest-spec') {
        if (width < 768) await page.locator('.doc-nav summary').click()
        await page.getByPlaceholder('Search docs').fill('CLI')
        await expect(page.locator('.doc-nav a:visible')).toHaveText(['CLI'])
        await expect(page.locator('pre.shiki').first()).toBeVisible()
        await expect(page.getByText('Schema v1', { exact: true })).toHaveAttribute(
          'href',
          /manifest-v1.json$/,
        )
      }
      if (slug === 'integrations') {
        const cards = page.locator('a[data-kind]:visible')
        const count = await cards.count()
        expect(count).toBeGreaterThanOrEqual(8)
        await page.getByPlaceholder('Search integrations').fill('no match abc')
        await expect(cards).toHaveCount(0)
        await expect(page.locator('#no-match')).toBeVisible()
        await page.getByPlaceholder('Search integrations').fill('')
        await page.locator('[data-category="core"]').click()
        await expect(cards).toHaveCount(6)
        await page.locator('[data-category="all"]').click()
        await expect(cards).toHaveCount(count)
      }
    }
    expect(failures).toEqual([])
    await page.close()
  }
  const plain = await browser.newPage({ javaScriptEnabled: false })
  await plain.goto(base)
  await expect(plain.locator('#faq details p')).toHaveCount(7)
  await expect(plain.locator('#faq details p').last()).toBeVisible()
} finally {
  await browser.close()
}
