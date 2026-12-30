FROM node:24-bookworm-slim AS build
WORKDIR /opt/flowkit
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build && npm prune --omit=dev --no-audit --no-fund

FROM node:24-bookworm-slim
WORKDIR /opt/flowkit
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 FLOW_DATA_DIR=/opt/flowkit/data
COPY --from=build /opt/flowkit/node_modules ./node_modules
COPY --from=build /opt/flowkit/.next ./.next
COPY --from=build /opt/flowkit/public ./public
COPY --from=build /opt/flowkit/scripts ./scripts
COPY package.json next.config.mjs ./
RUN mkdir -p data backups .next/cache && chown -R node:node data backups .next/cache
USER node
EXPOSE 3100
CMD ["node","node_modules/next/dist/bin/next","start","-H","0.0.0.0","-p","3100"]
