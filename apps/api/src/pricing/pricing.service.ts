import { Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../database/prisma.service.js';

const MILLION = 1_000_000;

/** Prix d'un modèle, en dollars américains par million de jetons. */
export interface Price {
  readonly inputPerMTok: Prisma.Decimal;
  readonly outputPerMTok: Prisma.Decimal;
}

/** Lit les prix en base et calcule le coût des appels. */
@Injectable()
export class PricingService {
  /** @param prisma accès à la base */
  constructor(private readonly prisma: PrismaService) {}

  /**
   * @param model identifiant du modèle
   * @returns son prix
   * @throws Error si le modèle n'a pas de prix : mieux vaut s'arrêter avant un appel au coût inconnu
   */
  async getPrice(model: string): Promise<Price> {
    const price = await this.prisma.pricingConfig.findUnique({ where: { model } });
    if (!price) {
      throw new Error(`Aucun prix pour le modèle ${model} dans la table PricingConfig.`);
    }
    return price;
  }
}

/**
 * Calcule le coût d'un appel.
 *
 * @param price prix du modèle
 * @param inputTokens jetons envoyés
 * @param outputTokens jetons produits, réflexion comprise
 * @returns le coût exact : `Decimal` évite les erreurs d'arrondi des nombres à virgule
 */
export function costOf(price: Price, inputTokens: number, outputTokens: number): Prisma.Decimal {
  return price.inputPerMTok
    .mul(inputTokens)
    .add(price.outputPerMTok.mul(outputTokens))
    .div(MILLION);
}
