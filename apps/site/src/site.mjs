import { URL } from 'node:url'
export const SITE_URL = 'https://tanzir71.github.io/trigloop/'
export const repo = 'https://github.com/tanzir71/trigloop'
export const url = (path = '') => new URL(path.replace(/^\//, ''), SITE_URL).pathname
export const absolute = (path = '') => new URL(url(path), SITE_URL).href
