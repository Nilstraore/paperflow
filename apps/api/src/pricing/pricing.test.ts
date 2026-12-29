import { describe, expect, it } from 'vitest';
import { Prisma } from '../../generated/prisma/client.js';
import { costOf } from './pricing.service.js';

describe('costOf', () => {
  const price = {
    inputPerMTok: new Prisma.Decimal('0.1'),
    outputPerMTok: new Prisma.Decimal('0.5'),
  };

  it('additionne les jetons envoyés et produits, au prix du million', () => {
    expect(costOf(price, 1_000_000, 200_000).toString()).toBe('0.2');
  });

  it('garde les très petits montants exacts', () => {
    expect(costOf(price, 3, 1).toFixed(10)).toBe('0.0000008000');
  });
});
