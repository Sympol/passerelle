# The build output is plain JavaScript with no native modules, so it is built once
# on the runner's own platform. Running npm under QEMU for arm64 crashes (SIGILL).
FROM --platform=$BUILDPLATFORM node:22-alpine AS build
WORKDIR /app
COPY . .
RUN npm ci && npm run build && npm prune --omit=dev

FROM node:22-alpine
LABEL org.opencontainers.image.source="https://github.com/nativia-co/passerelle" \
      org.opencontainers.image.description="Passerelle: one open source API for mobile money, with a local simulator" \
      org.opencontainers.image.licenses="Apache-2.0"
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/packages ./packages
# Transactions survive restarts when PASSERELLE_DATABASE points into this volume,
# e.g. -v passerelle:/data -e PASSERELLE_DATABASE=/data/passerelle.db
RUN mkdir /data && chown node:node /data
VOLUME /data
USER node
EXPOSE 8787
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:${PORT:-8787}/health || exit 1
ENTRYPOINT ["node", "packages/passerelle/dist/cli.js"]
# Default: the simulator. For production: docker run --env-file .env ghcr.io/nativia-co/passerelle start
CMD ["dev"]
