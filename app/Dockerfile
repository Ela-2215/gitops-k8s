# Image Docker de l'application
# 1) On part d'une image officielle contenant Node.js (version légère "alpine")
FROM node:24-alpine

# 2) Version de l'application, transmise par GitHub Actions au moment du build
ARG APP_VERSION=dev
ENV APP_VERSION=${APP_VERSION} \
    NODE_ENV=production

# 3) Dossier de travail dans le conteneur
WORKDIR /app

# 4) Installation des dépendances (uniquement celles de production)
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# 5) Copie du code de l'application
COPY src ./src

# 6) Sécurité : on n'exécute pas l'application en tant que root
USER node

# 7) Port utilisé par l'application, et commande de démarrage
EXPOSE 3000
CMD ["node", "src/server.js"]
