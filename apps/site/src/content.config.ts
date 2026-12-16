/// <reference types="astro/client" />
import { defineCollection, z } from 'astro:content'
import { glob } from 'astro/loaders'
const text = z.string().min(1)
const compare = defineCollection({
  loader: glob({ pattern: '*.json', base: './src/content/compare' }),
  schema: z.object({
    slug: text,
    competitor: text,
    title: text,
    metaDescription: text,
    h1: text,
    intro: text,
    source: z.string().url(),
    rows: z.array(z.array(text).min(3)).min(1),
    whenTheyFit: z.array(text).length(3),
    switching: z.array(text).length(3),
    faqs: z.array(z.object({ question: text, answer: text })).length(3),
    lastReviewed: z.string().date(),
  }),
})
export const collections = { compare }
