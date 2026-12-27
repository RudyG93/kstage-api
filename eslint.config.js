// Les erreurs que TypeScript laisse passer. Lancé par `npm run check`.
import eslint from '@eslint/js'
import { defineConfig, globalIgnores } from 'eslint/config'
import tseslint from 'typescript-eslint'

export default defineConfig(
  globalIgnores(['dist', 'eslint.config.js']),
  eslint.configs.recommended,
  tseslint.configs.recommendedTypeChecked,
  { languageOptions: { parserOptions: { projectService: true } } },
  {
    // Un module NestJS est souvent une classe vide : tout est dans son décorateur.
    rules: { '@typescript-eslint/no-extraneous-class': 'off' },
  },
  {
    // La page de documentation est du JavaScript de navigateur. `tsc -p site` y vérifie déjà
    // les noms et les types.
    files: ['site/*.js'],
    extends: [tseslint.configs.disableTypeChecked],
    rules: { 'no-undef': 'off' },
  },
)
