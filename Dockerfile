FROM node:22-alpine AS build
WORKDIR /app
COPY . .
RUN npm ci && npm run build && npm prune --omit=dev

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/packages ./packages
USER node
EXPOSE 8787
ENTRYPOINT ["node", "packages/passerelle/dist/cli.js"]
# Default: the simulator. For production: docker run --env-file .env passerelle start
CMD ["dev"]
