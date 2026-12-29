import { Module } from '@nestjs/common';
import { FileStorage } from './file-storage.js';

/** Stockage des fichiers téléversés. */
@Module({ providers: [FileStorage], exports: [FileStorage] })
export class StorageModule {}
