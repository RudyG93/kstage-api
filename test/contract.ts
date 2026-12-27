// Vérifie qu'une vraie réponse respecte `site/openapi.json`, champ par champ. `app.ts` l'appelle
// pour chaque demande des tests.
import { readFileSync } from 'node:fs'
import type { OpenAPIObject } from '@nestjs/swagger'
import { Ajv } from 'ajv'
import addFormats from 'ajv-formats'

const spec = JSON.parse(readFileSync('site/openapi.json', 'utf8')) as OpenAPIObject

// Un champ en trop est une erreur aussi : c'est ainsi qu'une colonne interne s'échapperait.
const schemas = Object.fromEntries(
  Object.entries(spec.components?.schemas ?? {}).map(([name, schema]) => [
    name,
    { ...schema, additionalProperties: false },
  ]),
)
const ajv = new Ajv({ strict: false, allErrors: true })
// ajv-formats est écrit en CommonJS : sa fonction est dans `default`.
addFormats.default(ajv)
ajv.addSchema({ $id: 'spec', components: { schemas } })

/** Les écarts entre la réponse et le contrat ; une liste vide si tout va bien. */
export async function contractErrors(path: string, response: Response): Promise<unknown[]> {
  const documented = spec.paths[path]?.get?.responses[String(response.status)]
  if (!documented || !('content' in documented)) return [`${response.status} is not documented`]
  const type = response.headers.get('content-type')?.split(';')[0] ?? ''
  const schema = documented.content?.[type]?.schema
  if (!schema || !('$ref' in schema)) return [`${type} is not documented`]
  const validate = ajv.getSchema(`spec${schema.$ref}`)
  if (!validate) return [`${schema.$ref} does not exist`]
  return validate(await response.clone().json()) ? [] : (validate.errors ?? [])
}
