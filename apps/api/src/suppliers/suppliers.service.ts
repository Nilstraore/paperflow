import { Injectable } from '@nestjs/common';
import type { Infos, Supplier, SupplierList } from '@paperflow/shared';
import { PrismaService } from '../database/prisma.service.js';

/** Regroupe les documents validés par fournisseur. */
@Injectable()
export class SuppliersService {
  /** @param prisma accès à la base */
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Seuls les documents validés comptent : une lecture douteuse fausserait un total.
   *
   * « PAPETERIE EXEMPLE » et « Papeterie Exemple » sont un seul fournisseur. Le nom affiché est celui
   * du document le plus récent.
   *
   * @returns les fournisseurs, du plus fréquent au moins fréquent
   */
  async list(): Promise<SupplierList> {
    const documents = await this.prisma.document.findMany({
      where: { status: 'VALIDATED', supplier: { not: null } },
      select: { supplier: true, currency: true, total: true, documentDate: true, infos: true },
      orderBy: [{ documentDate: 'desc' }, { createdAt: 'desc' }],
    });
    const groups = Map.groupBy(documents, ({ supplier }) => keyOf(supplier ?? ''));

    const items = [...groups.values()].flatMap((group): Supplier[] => {
      const [latest] = group;
      if (!latest) {
        return [];
      }
      const totals = Map.groupBy(group, ({ currency }) => currency ?? '');
      return [
        {
          nom: latest.supplier ?? '',
          documents: group.length,
          totaux: [...totals].map(([devise, lines]) => ({
            devise,
            // En centimes entiers : additionner des nombres à virgule laisse des restes.
            total:
              lines.reduce(
                (sum, { total }) => sum + Math.round((total?.toNumber() ?? 0) * 100),
                0,
              ) / 100,
          })),
          dernierDocument: latest.documentDate,
          infos: (group.find(({ infos }) => infos !== null)?.infos ?? {}) as Infos,
        },
      ];
    });
    return {
      items: items.sort((a, b) => b.documents - a.documents || a.nom.localeCompare(b.nom, 'fr')),
    };
  }
}

function keyOf(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLocaleLowerCase('fr');
}
