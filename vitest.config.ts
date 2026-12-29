// Les réglages des tests, lus par `npm test`.
import { defineConfig } from 'vitest/config'

// Le code de KStage, donné par `test/kstage/run.sh`. Sans lui, on ne peut rien lui comparer.
const kstage = process.env.KSTAGE_DIR

// Les tests lisent la base d'essai de `docker compose` (port 5433). Une autre base peut
// être donnée par ces deux variables.
export default defineConfig({
  // KStage écrit `@/lib/…` pour `src/lib/…`.
  resolve: { alias: kstage ? { '@': `${kstage}/src` } : {} },
  test: {
    include: ['test/**/*.test.ts'],
    exclude: kstage ? [] : ['test/kstage/**'],
    // Un fichier à la fois : `kstage_api` n'a droit qu'à cinq connexions, et chaque fichier
    // ouvre sa propre application.
    fileParallelism: false,
    env: {
      DATABASE_URL: process.env.DATABASE_URL ?? 'postgres://kstage_api:demo@localhost:5433/kstage',
      // Les tests envoient plus de demandes qu'un visiteur. La limite a ses propres tests.
      LIMIT_PER_MINUTE: '100000',
      LIMIT_PER_DAY: '100000',
      ADMIN_DATABASE_URL:
        process.env.ADMIN_DATABASE_URL ?? 'postgres://postgres:demo@localhost:5433/kstage',
    },
  },
})
