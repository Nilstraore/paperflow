import { z } from 'zod';
import { ZodValidationPipe } from './zod-validation.pipe.js';

/** Refuse un identifiant mal formé avant toute requête à la base. */
export const idPipe = new ZodValidationPipe(z.uuid('identifiant invalide'));
