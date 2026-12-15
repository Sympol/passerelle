FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json tsconfig.json ./
RUN npm ci
COPY src ./src
COPY test ./test
RUN npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/dist/src ./dist/src
COPY package.json ./
USER node
EXPOSE 8787
ENTRYPOINT ["node", "dist/src/cli/index.js"]
# Default: the simulator. For production: docker run --env-file .env passerelle start
CMD ["dev"]
