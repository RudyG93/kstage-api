// Les jours, écrits « 2027-01-31 ». Un jour n'est pas un instant : le ranger dans une `Date`
// obligerait à choisir un fuseau, et il avancerait ou reculerait selon le serveur.
// `Temporal` est la réponse de JavaScript à ce problème, présente dans Node.js depuis la 26.
// Utilisé par `calendar.dto.ts`, pour `from` et `to`.
import { ValidateBy } from 'class-validator'

function isDay(value: unknown): boolean {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  try {
    // Refuse le 30 février, que `new Date` changerait en 2 mars sans rien dire.
    Temporal.PlainDate.from(value)
    return true
  } catch {
    return false
  }
}

/** Un décorateur à nous, à côté de `@IsInt` ou `@Max` : le pipe le lit comme les autres. */
export const IsDay = () =>
  ValidateBy({
    name: 'isDay',
    validator: {
      validate: isDay,
      defaultMessage: (args) => `${args?.property} must be a real date like 2027-01-31`,
    },
  })

/** Le calendrier est celui de Séoul : à Tokyo ou à Paris, « aujourd'hui » y est le même. */
export const todayInKorea = (now = Temporal.Now.instant()) =>
  now.toZonedDateTimeISO('Asia/Seoul').toPlainDate().toString()
