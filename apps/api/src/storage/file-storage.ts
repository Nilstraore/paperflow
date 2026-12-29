import { Inject, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { APP_CONFIG, type AppConfig } from '../config/app-config.js';

const GENERATED_NAME = /^[0-9a-f-]{36}$/;

/** Range les fichiers téléversés sur le disque local, hors de tout dossier public. */
@Injectable()
export class FileStorage {
  /** @param config configuration, qui donne le dossier de stockage */
  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  /**
   * Écrit un fichier sous un nom généré.
   *
   * @param content contenu à conserver
   * @returns le nom généré, à garder en base
   * @throws Error si le disque refuse l'écriture
   */
  async save(content: Buffer): Promise<string> {
    const name = randomUUID();
    await mkdir(this.config.uploadDir, { recursive: true });
    // `wx` refuse d'écraser un fichier existant.
    await writeFile(this.pathOf(name), content, { flag: 'wx' });
    return name;
  }

  /**
   * @param name nom renvoyé par `save`
   * @returns le contenu du fichier
   * @throws Error si le fichier n'existe pas
   */
  read(name: string): Promise<Buffer> {
    return readFile(this.pathOf(name));
  }

  /**
   * Supprime un fichier. Ne fait rien s'il n'existe déjà plus.
   *
   * @param name nom renvoyé par `save`
   */
  async delete(name: string): Promise<void> {
    await rm(this.pathOf(name), { force: true });
  }

  /**
   * @param limit date limite
   * @returns les noms générés par `save` dont le fichier est plus ancien
   */
  async listOlderThan(limit: Date): Promise<string[]> {
    const names = await readdir(this.config.uploadDir).catch(() => []);
    const old: string[] = [];
    for (const name of names.filter((candidate) => GENERATED_NAME.test(candidate))) {
      if ((await stat(this.pathOf(name))).mtime < limit) {
        old.push(name);
      }
    }
    return old;
  }

  private pathOf(name: string): string {
    if (!GENERATED_NAME.test(name)) {
      throw new Error('Nom de fichier interne invalide.');
    }
    return join(this.config.uploadDir, name);
  }
}
