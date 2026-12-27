// Outils communs aux tests : une vraie application, ouverte sur un port libre, et de quoi
// l'interroger.
import type { LoggerService } from '@nestjs/common'
import type { NestExpressApplication } from '@nestjs/platform-express'
import { afterAll, beforeAll, expect } from 'vitest'
import { createApp } from '../src/create-app.js'
import { contractErrors } from './contract.js'

/** `logger` reçoit le journal de l'application ; sans lui, elle se tait. */
export async function startApp(
  logger: LoggerService | false = false,
): Promise<{ app: NestExpressApplication; url: string }> {
  const app = await createApp({ logger })
  await app.listen(0, '127.0.0.1')
  return { app, url: await app.getUrl() }
}

export type Params = Record<string, string>

/** Ouvre l'application le temps d'un fichier de tests. Chaque réponse est comparée au contrat. */
export function useApi() {
  let app: NestExpressApplication
  let url: string
  beforeAll(async () => ({ app, url } = await startApp()))
  afterAll(() => app.close())

  /** `route` est l'adresse telle qu'elle est documentée, si elle a une partie variable. */
  async function request(path: string, route = path.split('?')[0]!): Promise<Response> {
    const response = await fetch(url + path)
    expect(await contractErrors(route, response)).toEqual([])
    return response
  }

  async function get<T>(path: string, params: Params = {}, route = path): Promise<T> {
    const response = await request(`${path}?${new URLSearchParams(params).toString()}`, route)
    expect(response.status).toBe(200)
    return (await response.json()) as T
  }

  return { request, get }
}

type Page<Item> = { data: Item[]; next_cursor: string | null }

/** Lit une liste deux éléments à la fois, jusqu'au bout. */
export async function readByTwos<Item>(read: (params: Params) => Promise<Page<Item>>) {
  const items: Item[] = []
  let cursor: string | null = null
  do {
    const page: Page<Item> = await read({ limit: '2', ...(cursor ? { cursor } : {}) })
    expect(page.data.length).toBeLessThanOrEqual(2)
    // Une suite annoncée, puis vide, ferait faire une demande pour rien.
    expect(page.data.length).toBeGreaterThan(0)
    items.push(...page.data)
    cursor = page.next_cursor
  } while (cursor)
  return items
}

/** Un curseur fabriqué à la main, comme le ferait un curieux. */
export const forge = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url')
