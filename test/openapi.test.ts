// Le contrat du dépôt est-il celui du code ? Aussi ce que lance `npm run openapi`.
import { expect, it } from 'vitest'
import { createApp } from '../src/create-app.js'
import { describeApi } from '../src/openapi.js'

it('site/openapi.json décrit le code actuel (sinon : npm run openapi)', async () => {
  const app = await createApp({ logger: false })
  await app.init()
  const spec = JSON.stringify(describeApi(app), null, 2) + '\n'
  await app.close()
  await expect(spec).toMatchFileSnapshot('../site/openapi.json')
})
