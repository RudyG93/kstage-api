import { defineConfig } from 'vitest/config'

// Les tests lisent la base d'essai de `docker compose` (port 5433). Une autre base peut
// être donnée par ces deux variables.
export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    env: {
      DATABASE_URL: process.env.DATABASE_URL ?? 'postgres://kstage_api:demo@localhost:5433/kstage',
      ADMIN_DATABASE_URL:
        process.env.ADMIN_DATABASE_URL ?? 'postgres://postgres:demo@localhost:5433/kstage',
    },
  },
})
