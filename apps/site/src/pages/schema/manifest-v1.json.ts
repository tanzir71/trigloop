import { manifestJsonSchema } from '@trigloop/schema'
export function GET() {
  return Response.json(manifestJsonSchema())
}
