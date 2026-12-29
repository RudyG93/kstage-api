// Réduit un nom à ses lettres et ses chiffres : « Café (N)O-VA » devient « cafenova ». Deux
// écritures du même nom deviennent alors identiques.
//
// Repris de `normalize`, dans `src/lib/scrapers/group-match.ts` de KStage. Utilisé par
// `discography.ts` et `release-artist.ts`.
export const plainName = (name: string) =>
  name
    // Sépare les accents de leur lettre, les retire, puis recolle les syllabes coréennes, que
    // la première étape avait séparées aussi.
    .normalize('NFKD')
    .toLowerCase()
    .replace(/\p{M}+/gu, '')
    .normalize('NFC')
    .replace(/[^\p{L}\p{N}]+/gu, '')
