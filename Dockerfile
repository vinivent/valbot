FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production NODE_OPTIONS=--disable-warning=ExperimentalWarning
# Sem dependências de runtime: o Node 24 já roda TypeScript e traz SQLite.
COPY package.json ./
COPY src ./src
COPY openbot ./openbot
RUN mkdir -p /app/data && chown node:node /app/data
USER node
EXPOSE 8787
CMD ["node", "src/main.ts"]
