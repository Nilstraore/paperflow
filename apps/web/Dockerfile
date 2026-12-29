# syntax=docker/dockerfile:1
# Contexte de construction : la racine du dépôt.

# --- Développement : tout le dépôt, avec les outils ---
FROM node:24-alpine AS dev
WORKDIR /app
RUN chown node:node /app
USER node
COPY --chown=node:node package.json package-lock.json ./
COPY --chown=node:node apps/api/package.json apps/api/
COPY --chown=node:node apps/web/package.json apps/web/
COPY --chown=node:node packages/shared/package.json packages/shared/
RUN npm ci
COPY --chown=node:node . .
RUN npm run setup
CMD ["npm", "run", "dev", "-w", "@paperflow/web", "--", "--host"]

# --- Compilation ---
FROM dev AS build
RUN npm run build -w @paperflow/web

# --- Production : des fichiers statiques servis par Nginx, sans Node.js ---
FROM nginxinc/nginx-unprivileged:1.30-alpine AS prod
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/web/dist /usr/share/nginx/html
