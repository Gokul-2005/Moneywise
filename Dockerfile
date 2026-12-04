# MoneyWise — single container: Express API + the built React client (same origin, so the
# SameSite=Strict refresh cookie works). Build from the repo root:  docker build -t moneywise .
# NOTE: written but not yet built/run by the author (no Docker on the dev machine).

# ---- build ---------------------------------------------------------------
FROM node:22-slim AS build
WORKDIR /app
# Prisma's engines need OpenSSL; bcrypt ships prebuilt binaries for glibc.
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
COPY shared/package.json shared/
COPY server/package.json server/
COPY client/package.json client/
# `postinstall` runs `prisma generate`, so the schema must be present first.
COPY server/prisma server/prisma
RUN npm ci
COPY . .
# The client calls the API on its own origin.
ENV VITE_API_URL=/api/v1
RUN npm run build

# ---- runtime ---------------------------------------------------------------
FROM node:22-slim AS runtime
ENV NODE_ENV=production PORT=4000
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
# Dependencies are kept whole: the Prisma CLI (a devDependency) runs `migrate deploy` on start.
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/server/package.json ./server/package.json
COPY --from=build /app/server/prisma ./server/prisma
COPY --from=build /app/server/dist ./server/dist
COPY --from=build /app/client/dist ./client/dist
ENV CLIENT_DIST=/app/client/dist
USER node
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/api/v1/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
# Apply pending migrations, then start. A failed migration stops the container.
CMD ["sh", "-c", "npx prisma migrate deploy --schema server/prisma/schema.prisma && node server/dist/server.js"]
