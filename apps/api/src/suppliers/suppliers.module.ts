import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { SuppliersController } from './suppliers.controller.js';
import { SuppliersService } from './suppliers.service.js';

/** Fournisseurs, déduits des documents validés. */
@Module({
  imports: [DatabaseModule],
  controllers: [SuppliersController],
  providers: [SuppliersService],
})
export class SuppliersModule {}
