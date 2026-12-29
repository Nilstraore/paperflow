import { Controller, Get } from '@nestjs/common';
import type { SupplierList } from '@paperflow/shared';
import { SuppliersService } from './suppliers.service.js';

/** Fournisseurs rencontrés. */
@Controller('suppliers')
export class SuppliersController {
  /** @param suppliers service des fournisseurs */
  constructor(private readonly suppliers: SuppliersService) {}

  /**
   * `GET /suppliers`.
   *
   * @returns les fournisseurs, avec leurs totaux et leurs coordonnées
   */
  @Get()
  list(): Promise<SupplierList> {
    return this.suppliers.list();
  }
}
