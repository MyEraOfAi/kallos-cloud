FROM node:20-alpine

WORKDIR /app/apps/api-gateway

COPY apps/api-gateway/package.json apps/api-gateway/pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

COPY apps/api-gateway/ .
RUN pnpm build

EXPOSE 3000

CMD ["node", "dist/index.js"]
