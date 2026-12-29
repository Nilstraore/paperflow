# syntax=docker/dockerfile:1
# Contexte de construction : la racine du dépôt.
# La version doit être celle de `@playwright/test` dans package.json : l'image contient ses navigateurs.
FROM mcr.microsoft.com/playwright:v1.63.0-noble
WORKDIR /e2e
RUN chown pwuser:pwuser /e2e
USER pwuser
RUN npm init --yes >/dev/null && npm install --no-fund --no-audit @playwright/test@1.63.0
COPY --chown=pwuser:pwuser tsconfig.base.json /tsconfig.base.json
COPY --chown=pwuser:pwuser e2e/ .
CMD ["npx", "playwright", "test"]
