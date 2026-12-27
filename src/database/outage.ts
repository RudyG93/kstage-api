// Distingue une panne de la base d'une erreur dans notre code. La première passe toute seule :
// on répond 503, « réessaie plus tard ». La seconde est un bug : 500, et il faut la corriger.
// Utilisé par `problem.filter.ts`, qui répond, et `cache.ts`, qui ressort alors l'ancien.
import pg from 'pg'

// Les codes d'erreur de PostgreSQL vont par familles, données par leurs deux premiers signes.
const OUTAGES = new Set([
  '08', // connexion rompue
  '53', // plus de place : trop de connexions, disque plein
  '57', // arrêt en cours, ou lecture coupée au bout de trois secondes
  'XX', // panne interne ; c'est aussi ainsi que le relais de Supabase refuse une connexion
])

export function isOutage(error: unknown): boolean {
  if (error instanceof pg.DatabaseError) return OUTAGES.has(error.code?.slice(0, 2) ?? '')
  if (!(error instanceof Error)) return false
  // `syscall` : le réseau lui-même a échoué, par exemple « connect ECONNREFUSED ».
  if ('syscall' in error) return true
  if (error instanceof AggregateError) return error.errors.some(isOutage)
  // `pg` n'a pas de code pour ces cas-là, seulement un message.
  return /^(Connection terminated|timeout exceeded when trying to connect|timeout expired|Client has encountered a connection error)/.test(
    error.message,
  )
}
