import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query } from '@nestjs/common';
import {
  type DocumentQuery,
  DocumentQuerySchema,
  type ReviewQueue,
  type ReviewRequest,
  ReviewRequestSchema,
} from '@paperflow/shared';
import { idPipe } from '../errors/id.pipe.js';
import { ZodValidationPipe } from '../errors/zod-validation.pipe.js';
import { ReviewsService } from './reviews.service.js';

/** Routes des réviseurs. */
@Controller()
export class ReviewsController {
  /** @param reviews service des revues */
  constructor(private readonly reviews: ReviewsService) {}

  /**
   * `GET /reviews/queue`.
   *
   * @param query pagination
   * @returns les documents à vérifier
   */
  @Get('reviews/queue')
  queue(
    @Query(new ZodValidationPipe(DocumentQuerySchema.omit({ status: true })))
    query: Omit<DocumentQuery, 'status'>,
  ): Promise<ReviewQueue> {
    return this.reviews.queue(query);
  }

  /**
   * `POST /documents/:id/review`.
   *
   * @param id identifiant du document
   * @param request décision du réviseur
   * @throws ApiError 400, 404, 409 ou 422 selon le problème
   */
  @Post('documents/:id/review')
  @HttpCode(HttpStatus.NO_CONTENT)
  decide(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(ReviewRequestSchema)) request: ReviewRequest,
  ): Promise<void> {
    return this.reviews.decide(id, request);
  }
}
