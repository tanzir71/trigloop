import { Marked, Renderer } from 'marked'
import { codeToHtml } from 'shiki'

export async function renderGuide(source: string) {
  const headings: { id: string; text: string }[] = []
  const renderer = new Renderer()
  renderer.heading = function ({ tokens, depth, text }) {
    const name = text.replace(/[`*_]/g, '')
    const id = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
    if (depth === 2) headings.push({ id, text: name })
    return (
      '<h' + depth + ' id="' + id + '">' + this.parser.parseInline(tokens) + '</h' + depth + '>'
    )
  }
  const parser = new Marked({ renderer })
  const tokens = parser.lexer(source)
  await Promise.all(
    tokens.map(async (token, index) => {
      if (token.type !== 'code') return
      const html = await codeToHtml(token.text, {
        lang: token.lang || 'text',
        theme: 'github-dark',
        colorReplacements: { '#24292e': '#131318' },
      })
      tokens[index] = { type: 'html', raw: token.raw, text: html, pre: true, block: true }
    }),
  )
  return { html: parser.parser(tokens), headings }
}
