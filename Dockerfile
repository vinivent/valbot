# Etapa 1: gera o site (React + Vite) em web/dist.
FROM node:24-slim AS web
WORKDIR /web
COPY web/package.json web/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY web/ ./
RUN npm run build

# Etapa 2: o servidor. Sem dependências de runtime: o Node 24 já roda TypeScript e traz SQLite.
FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production NODE_OPTIONS=--disable-warning=ExperimentalWarning
COPY package.json ./
COPY src ./src
COPY openbot ./openbot
COPY --from=web /web/dist ./web/dist
RUN mkdir -p /app/data && chown node:node /app/data
USER node
EXPOSE 8787
CMD ["node", "src/main.ts"]
