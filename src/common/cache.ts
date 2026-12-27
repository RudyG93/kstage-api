// Garde les réponses en mémoire quelques minutes. Les données ne changent que quelques fois
// par jour : relire la base à chaque demande ne servirait qu'à la fatiguer.
// Utilisé par `cache.interceptor.ts`, qui décide quelles réponses y passent.
import { Injectable } from '@nestjs/common'
import { isOutage } from '../database/outage.js'

interface Entry {
  value: unknown
  freshUntil: number
  isStale: boolean
}

/** HIT : déjà en mémoire. MISS : lu dans la base. STALE : ancien, car la base est en panne. */
export type CacheState = 'HIT' | 'MISS' | 'STALE'

export const FRESH_SECONDS = 300
const RETRY_SECONDS = 30
/** Au plus 500 réponses, d'environ 50 Ko pour les plus grosses : loin des 512 Mo du serveur. */
const MAX_ENTRIES = 500

@Injectable()
export class Cache {
  // Une `Map` se souvient de l'ordre d'arrivée : la première entrée est la plus ancienne.
  private readonly entries = new Map<string, Entry>()
  private readonly loading = new Map<string, Promise<Entry>>()

  /** La réponse gardée sous cette clé, ou celle de `load`, qui sera gardée à son tour. */
  async read(
    key: string,
    load: () => Promise<unknown>,
  ): Promise<{ value: unknown; state: CacheState }> {
    const known = this.entries.get(key)
    if (known && known.freshUntil > Date.now()) {
      this.store(key, known)
      return { value: known.value, state: known.isStale ? 'STALE' : 'HIT' }
    }

    // Cent personnes demandent la même page au même instant : une seule lecture, et les
    // quatre-vingt-dix-neuf autres attendent son résultat.
    let pending = this.loading.get(key)
    if (!pending) {
      pending = this.load(key, load, known).finally(() => this.loading.delete(key))
      this.loading.set(key, pending)
    }
    const { value, isStale } = await pending
    return { value, state: isStale ? 'STALE' : 'MISS' }
  }

  private async load(
    key: string,
    load: () => Promise<unknown>,
    known: Entry | undefined,
  ): Promise<Entry> {
    try {
      const entry = { value: await load(), freshUntil: inSeconds(FRESH_SECONDS), isStale: false }
      this.store(key, entry)
      return entry
    } catch (error) {
      // Une erreur 404 ou 400 passe telle quelle, et ne se garde pas. Mais si la base est en
      // panne, une réponse d'il y a une heure vaut mieux que rien.
      if (!known || !isOutage(error)) throw error
      const entry = { ...known, freshUntil: inSeconds(RETRY_SECONDS), isStale: true }
      this.store(key, entry)
      return entry
    }
  }

  /** Range l'entrée en dernier ; s'il y en a trop, oublie celle qui n'a pas servi depuis longtemps. */
  private store(key: string, entry: Entry): void {
    this.entries.delete(key)
    this.entries.set(key, entry)
    if (this.entries.size > MAX_ENTRIES) this.entries.delete(this.entries.keys().next().value!)
  }
}

const inSeconds = (seconds: number) => Date.now() + seconds * 1_000
