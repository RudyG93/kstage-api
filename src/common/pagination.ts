// La pagination « par curseur », commune à toutes les listes.
//
// Le curseur note le dernier élément reçu ; la page suivante commence juste après. Avec des
// numéros de page, un groupe ajouté entre deux demandes décalerait tout : un élément serait
// vu deux fois, ou jamais. Et la base n'a pas à relire les pages déjà données.
import { BadRequestException, type Type as Class } from '@nestjs/common'
import { ApiProperty } from '@nestjs/swagger'
import { Type } from 'class-transformer'
import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator'

export class PageQuery {
  @ApiProperty({
    required: false,
    description: 'Value of `next_cursor` in the previous page. Omit it for the first page.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  cursor?: string

  @ApiProperty({ required: false, type: 'integer', minimum: 1, maximum: 100, default: 50 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 50
}

/**
 * Fabrique la classe d'une page : `class DiscPage extends pageOf(Disc) {}`. Le `Page<Disc>` de
 * TypeScript n'existe plus une fois le code lancé, et la documentation a besoin de la classe.
 */
export function pageOf<Item>(item: Class<Item>) {
  class Page {
    @ApiProperty({ type: [item] })
    data!: Item[]

    @ApiProperty({ type: String, nullable: true, description: '`null` on the last page.' })
    next_cursor!: string | null
  }
  return Page
}

/**
 * Où s'arrête une page : la valeur qui trie la liste, puis de quoi départager les égalités.
 * Sans quoi deux sorties du même jour, à cheval sur deux pages, se perdraient.
 */
export type Position = [sort: string, id: string]

/**
 * Coupe la page, et prépare le curseur de la suivante. `rows` doit avoir été demandé avec
 * `limit + 1` lignes : la ligne en trop dit qu'il y a une suite, sans avoir à compter.
 */
export function toPage<Row>(
  rows: readonly Row[],
  limit: number,
  positionOf: (row: Row) => Position,
): { rows: Row[]; next_cursor: string | null } {
  const page = rows.slice(0, limit)
  const last = page.at(-1)
  const hasMore = rows.length > limit && last !== undefined
  return { rows: page, next_cursor: hasMore ? encodeCursor(positionOf(last)) : null }
}

/** Illisible exprès : personne ne doit en fabriquer un, pour qu'on puisse en changer la forme. */
function encodeCursor(position: Position): string {
  return Buffer.from(JSON.stringify(position)).toString('base64url')
}

/** Un curseur vient du dehors : rien ne dit qu'il soit à nous, ni de cette liste-ci. */
export function decodeCursor(
  cursor: string | undefined,
  expected: { sort: RegExp; id: RegExp },
): Position | null {
  if (cursor === undefined) return null
  try {
    const position: unknown = JSON.parse(Buffer.from(cursor, 'base64url').toString())
    if (Array.isArray(position) && position.length === 2) {
      const [sort, id] = position as unknown[]
      if (typeof sort === 'string' && typeof id === 'string') {
        if (expected.sort.test(sort) && expected.id.test(id)) return [sort, id]
      }
    }
  } catch {
    // Même réponse que pour un curseur lisible mais faux, juste en dessous.
  }
  throw new BadRequestException('cursor is not valid; use the next_cursor of a previous page')
}

export const SLUG = /^[a-z0-9-]{1,100}$/
export const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/
