FROM node:20-alpine AS base
WORKDIR /app
COPY package*.json ./

# ---------- test (usado pelo Jenkins): docker build --target test . ----------
FROM base AS test
RUN npm ci
COPY src ./src
COPY test ./test
RUN npm test

# ---------- runtime ----------
FROM base AS runtime
ENV NODE_ENV=production
RUN npm ci --omit=dev
COPY src ./src
# Pasta das contas (login/cadastro): precisa ser gravável pelo usuário "node"
RUN mkdir -p /data && chown node:node /data
VOLUME /data
USER node
EXPOSE 7531

# /live só confirma que o gateway está de pé (o /health depende dos outros serviços)
HEALTHCHECK --interval=15s --timeout=5s --start-period=15s --retries=5 \
  CMD node -e "fetch('http://localhost:'+(process.env.PORT||7531)+'/live').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "src/servidor.js"]
