import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  // `prisma generate` n'a pas besoin de la base : l'adresse peut donc être absente à ce moment-là.
  datasource: { url: process.env.DATABASE_URL ?? '' },
});
