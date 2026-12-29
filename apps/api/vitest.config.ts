import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // L'injection de dépendances de NestJS lit les métadonnées des décorateurs.
  // Le compilateur par défaut de Vitest ne les produit pas, SWC oui.
  plugins: [swc.vite({ module: { type: 'es6' } })],
  test: { include: ['src/**/*.test.ts'], globalSetup: ['test/database.ts'] },
});
