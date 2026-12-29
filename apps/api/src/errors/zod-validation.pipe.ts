import { HttpStatus, type PipeTransform } from '@nestjs/common';
import type { z } from 'zod';
import { ApiError } from './api-error.js';

/** Valide une entrée externe avec un schéma zod avant qu'elle n'atteigne le contrôleur. */
export class ZodValidationPipe<T extends z.ZodType> implements PipeTransform<unknown, z.output<T>> {
  /** @param schema schéma attendu */
  constructor(private readonly schema: T) {}

  /**
   * @param value valeur reçue
   * @returns la valeur validée et convertie
   * @throws ApiError 400 avec la liste des champs refusés, sans leur valeur
   */
  transform(value: unknown): z.output<T> {
    const result = this.schema.safeParse(value);
    if (!result.success) {
      const details = result.error.issues.map(
        (issue) => `${issue.path.join('.') || '(racine)'} : ${issue.message}`,
      );
      throw new ApiError(
        HttpStatus.BAD_REQUEST,
        'INVALID_INPUT',
        'Certaines données sont invalides.',
        details,
      );
    }
    return result.data;
  }
}
