import { zodToJsonSchema } from 'zod-to-json-schema'
import { ManifestShape } from './manifest'
import { FieldSpecSchema, FieldRefSchema, ConditionSchema } from './fields'

export function manifestJsonSchema() {
  const schema = zodToJsonSchema(ManifestShape, {
    name: 'IntegrationManifest',
    definitions: {
      FieldSpec: FieldSpecSchema,
      Condition: ConditionSchema,
      FieldReference: FieldRefSchema,
    },
  })
  // Keep nested references (e.g. FieldSpec/properties/key) pointing at the original object.
  const result: typeof schema = JSON.parse(
    JSON.stringify(schema, (key, value) =>
      key === '$ref' && value === '#/definitions/FieldSpec' ? '#/definitions/FieldOrRef' : value,
    ),
  )
  result.definitions!.FieldOrRef = {
    anyOf: [{ $ref: '#/definitions/FieldSpec' }, { $ref: '#/definitions/FieldReference' }],
  }
  return result
}
