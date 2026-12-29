# syntax=docker/dockerfile:1
# Contexte de construction : la racine du dépôt.
# Image commune à l'API et au worker : seule la commande change.

# --- Développement : tout le dépôt, avec les outils (tests, lint, Prisma) ---
FROM node:24-alpine AS dev
WORKDIR /app
# Un volume vide reprend le propriétaire de ce dossier : l'utilisateur node peut donc y écrire.
RUN mkdir -p /data/uploads && chown node:node /app /data/uploads
USER node
# Les manifestes d'abord : `npm ci` n'est rejoué que si une dépendance change.
COPY --chown=node:node package.json package-lock.json ./
COPY --chown=node:node apps/api/package.json apps/api/
COPY --chown=node:node apps/web/package.json apps/web/
COPY --chown=node:node packages/shared/package.json packages/shared/
RUN npm ci
COPY --chown=node:node . .
RUN npm run setup
CMD ["npm", "run", "start:dev", "-w", "@paperflow/api"]

# --- Compilation ---
FROM dev AS build
RUN npm run build -w @paperflow/api

# --- Dépendances d'exécution seulement ---
FROM node:24-alpine AS prod-deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
# `--omit=optional` écarte l'outil Prisma, une dépendance facultative de @prisma/client.
RUN npm ci --omit=dev --omit=optional --workspace=@paperflow/api --workspace=@paperflow/shared

# --- Production : code compilé, fichiers en lecture seule pour l'utilisateur node ---
FROM node:24-alpine AS prod
ENV NODE_ENV=production
WORKDIR /app
COPY --from=prod-deps /app ./
COPY --from=build /app/packages/shared/dist packages/shared/dist
COPY --from=build /app/apps/api/dist apps/api/dist
RUN mkdir -p /data/uploads && chown node:node /data/uploads
USER node
CMD ["node", "apps/api/dist/src/main.js"]
