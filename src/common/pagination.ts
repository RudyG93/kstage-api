// La pagination « par curseur », commune à toutes les listes.
//
// Le curseur note le dernier élément reçu ; la page suivante commence juste après. Avec des
// numéros de page, un groupe ajouté entre deux demandes décalerait tout : un élément serait
// vu deux fois, ou jamais. Et la base n'a pas à relire les pages déjà données.
import { BadRequestException } from '@nestjs/common'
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
  @MaxLength(300)
  cursor?: string

  @ApiProperty({ required: false, type: 'integer', minimum: 1, maximum: 100, default: 50 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 50
}

/** Illisible exprès : personne ne doit en fabriquer un, pour qu'on puisse en changer la forme. */
export function encodeCursor(position: readonly (string | number)[]): string {
  return Buffer.from(JSON.stringify(position)).toString('base64url')
}

/** Un curseur vient du dehors : rien ne dit qu'il soit à nous. `isValid` le vérifie. */
export function decodeCursor<T>(cursor: string, isValid: (value: unknown) => value is T): T {
  try {
    const position: unknown = JSON.parse(Buffer.from(cursor, 'base64url').toString())
    if (isValid(position)) return position
  } catch {
    // Même réponse que pour un curseur lisible mais faux, juste en dessous.
  }
  throw new BadRequestException('cursor is not valid; use the next_cursor of a previous page')
}
