import { GET as summary } from './llms.txt'
import { spec } from '../catalog'
export async function GET() {
  return new Response((await summary().text()) + '\n' + spec)
}
