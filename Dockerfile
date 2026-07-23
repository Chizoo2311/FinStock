FROM node:20-alpine AS client-build

WORKDIR /app/client

COPY client/package.json ./
COPY client/package-lock.json ./
RUN npm ci || npm install

COPY client/ ./
RUN npm run build

FROM node:20-alpine AS server-run

WORKDIR /app/server

COPY server/package.json ./
COPY server/package-lock.json ./
RUN npm ci --omit=dev || npm install --omit=dev

COPY server/ ./
COPY --from=client-build /app/client/dist ../client/dist

ENV NODE_ENV=production
EXPOSE 5000

CMD ["npm", "start"]